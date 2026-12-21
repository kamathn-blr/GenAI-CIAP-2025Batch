from datetime import datetime, timezone, timedelta
from flask import Blueprint, request
from app.models import db, Task, Subtask
from app.utils.auth import token_required
from app.utils.responses import success_response, error_response
from app.utils.validators import parse_iso_datetime

tasks_bp = Blueprint("tasks", __name__, url_prefix="/api/tasks")

@tasks_bp.route("", methods=["GET"])
@token_required
def get_tasks(current_user):
    query = Task.query.filter_by(user_id=current_user.id)

    # Filter
    filter_type = request.args.get("filter", "all").lower()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    today_start = datetime(now.year, now.month, now.day)
    today_end = today_start + timedelta(days=1)

    if filter_type == "today":
        query = query.filter(Task.deadline >= today_start, Task.deadline < today_end)
    elif filter_type == "upcoming":
        query = query.filter(Task.deadline >= today_end, Task.status != "Completed")
    elif filter_type == "overdue":
        query = query.filter(Task.deadline < now, Task.status != "Completed")
    elif filter_type == "completed":
        query = query.filter_by(status="Completed")

    # Subject filter
    subject = request.args.get("subject")
    if subject:
        query = query.filter(Task.subject == subject)

    # Priority filter
    priority = request.args.get("priority")
    if priority:
        query = query.filter(Task.priority == priority)

    # Search
    search = request.args.get("search", "").strip()
    if search:
        query = query.filter((Task.title.ilike(f"%{search}%")) | (Task.description.ilike(f"%{search}%")))

    # Sorting
    sort_by = request.args.get("sort", "deadline").lower()
    if sort_by == "priority":
        # Critical, High, Medium, Low
        priority_order = db.case(
            (Task.priority == "Critical", 1),
            (Task.priority == "High", 2),
            (Task.priority == "Medium", 3),
            else_=4
        )
        query = query.order_by(priority_order)
    elif sort_by == "created":
        query = query.order_by(Task.created_at.desc())
    else: # deadline
        query = query.order_by(Task.deadline.asc().nullslast(), Task.created_at.desc())

    tasks = query.all()
    return success_response([t.to_dict() for t in tasks])

@tasks_bp.route("", methods=["POST"])
@token_required
def create_task(current_user):
    data = request.get_json() or {}
    title = (data.get("title") or "").strip()
    if not title:
        return error_response("Task title is required", status_code=400)

    deadline = parse_iso_datetime(data.get("deadline"))
    priority = data.get("priority", "Medium")
    if priority not in ["Critical", "High", "Medium", "Low"]:
        priority = "Medium"

    status = data.get("status", "Pending")
    if status not in ["Pending", "In Progress", "Completed"]:
        status = "Pending"

    task = Task(
        user_id=current_user.id,
        title=title,
        description=data.get("description", "").strip(),
        subject=data.get("subject", "General").strip() or "General",
        priority=priority,
        status=status,
        deadline=deadline,
        estimated_duration=int(data.get("estimated_duration", 60) or 60)
    )
    db.session.add(task)
    db.session.flush()

    # Add subtasks if provided
    subtasks_data = data.get("subtasks", [])
    for idx, st_data in enumerate(subtasks_data):
        st_title = st_data if isinstance(st_data, str) else st_data.get("title", "")
        if st_title and st_title.strip():
            subtask = Subtask(
                task_id=task.id,
                title=st_title.strip(),
                is_completed=bool(st_data.get("is_completed", False)) if isinstance(st_data, dict) else False,
                order_index=idx
            )
            db.session.add(subtask)

    db.session.commit()
    return success_response(task.to_dict(), message="Task created successfully", status_code=201)

@tasks_bp.route("/<int:task_id>", methods=["GET"])
@token_required
def get_task(current_user, task_id):
    task = db.session.get(Task, task_id)
    if not task or task.user_id != current_user.id:
        return error_response("Task not found", status_code=404)
    return success_response(task.to_dict())

@tasks_bp.route("/<int:task_id>", methods=["PUT"])
@token_required
def update_task(current_user, task_id):
    task = db.session.get(Task, task_id)
    if not task or task.user_id != current_user.id:
        return error_response("Task not found", status_code=404)

    data = request.get_json() or {}
    if "title" in data:
        title = data["title"].strip()
        if not title:
            return error_response("Task title cannot be empty", status_code=400)
        task.title = title

    if "description" in data:
        task.description = data["description"]
    if "subject" in data:
        task.subject = data["subject"].strip() or "General"
    if "priority" in data and data["priority"] in ["Critical", "High", "Medium", "Low"]:
        task.priority = data["priority"]
    if "status" in data and data["status"] in ["Pending", "In Progress", "Completed"]:
        task.status = data["status"]
    if "deadline" in data:
        task.deadline = parse_iso_datetime(data["deadline"])
    if "estimated_duration" in data:
        task.estimated_duration = int(data["estimated_duration"] or 0)

    db.session.commit()
    return success_response(task.to_dict(), message="Task updated successfully")

@tasks_bp.route("/<int:task_id>", methods=["DELETE"])
@token_required
def delete_task(current_user, task_id):
    task = db.session.get(Task, task_id)
    if not task or task.user_id != current_user.id:
        return error_response("Task not found", status_code=404)

    db.session.delete(task)
    db.session.commit()
    return success_response(message="Task deleted successfully")

@tasks_bp.route("/<int:task_id>/status", methods=["PATCH"])
@token_required
def update_task_status(current_user, task_id):
    task = db.session.get(Task, task_id)
    if not task or task.user_id != current_user.id:
        return error_response("Task not found", status_code=404)

    data = request.get_json() or {}
    new_status = data.get("status")
    if new_status not in ["Pending", "In Progress", "Completed"]:
        # If no status passed, toggle between Pending and Completed
        new_status = "Pending" if task.status == "Completed" else "Completed"

    task.status = new_status
    db.session.commit()
    return success_response(task.to_dict(), message=f"Task marked as {new_status}")

@tasks_bp.route("/<int:task_id>/subtasks", methods=["POST"])
@token_required
def add_subtask(current_user, task_id):
    task = db.session.get(Task, task_id)
    if not task or task.user_id != current_user.id:
        return error_response("Task not found", status_code=404)

    data = request.get_json() or {}
    title = (data.get("title") or "").strip()
    if not title:
        return error_response("Subtask title is required", status_code=400)

    subtask = Subtask(
        task_id=task.id,
        title=title,
        is_completed=False,
        order_index=len(task.subtasks)
    )
    db.session.add(subtask)
    db.session.commit()
    return success_response(subtask.to_dict(), message="Subtask added", status_code=201)

@tasks_bp.route("/subtasks/<int:subtask_id>/toggle", methods=["PATCH"])
@token_required
def toggle_subtask(current_user, subtask_id):
    subtask = db.session.get(Subtask, subtask_id)
    if not subtask:
        return error_response("Subtask not found", status_code=404)

    # Validate ownership
    if subtask.task and subtask.task.user_id != current_user.id:
        return error_response("Unauthorized", status_code=403)
    if subtask.assignment and subtask.assignment.user_id != current_user.id:
        return error_response("Unauthorized", status_code=403)

    subtask.is_completed = not subtask.is_completed

    # If associated with an assignment, recalculate assignment progress
    if subtask.assignment:
        total = len(subtask.assignment.subtasks)
        if total > 0:
            completed = sum(1 for s in subtask.assignment.subtasks if (s.is_completed if s.id != subtask.id else subtask.is_completed))
            subtask.assignment.completion_percentage = int((completed / total) * 100)
            if subtask.assignment.completion_percentage == 100:
                subtask.assignment.status = "Completed"
            elif subtask.assignment.completion_percentage > 0:
                subtask.assignment.status = "In Progress"

    db.session.commit()
    return success_response(subtask.to_dict())

@tasks_bp.route("/subtasks/<int:subtask_id>", methods=["DELETE"])
@token_required
def delete_subtask(current_user, subtask_id):
    subtask = db.session.get(Subtask, subtask_id)
    if not subtask:
        return error_response("Subtask not found", status_code=404)

    if subtask.task and subtask.task.user_id != current_user.id:
        return error_response("Unauthorized", status_code=403)
    if subtask.assignment and subtask.assignment.user_id != current_user.id:
        return error_response("Unauthorized", status_code=403)

    db.session.delete(subtask)
    db.session.commit()
    return success_response(message="Subtask removed")
