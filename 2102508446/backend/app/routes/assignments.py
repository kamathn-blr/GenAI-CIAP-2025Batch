from datetime import datetime, timezone, timedelta
from flask import Blueprint, request
from app.models import db, Assignment, Subtask
from app.utils.auth import token_required
from app.utils.responses import success_response, error_response
from app.utils.validators import parse_iso_datetime

assignments_bp = Blueprint("assignments", __name__, url_prefix="/api/assignments")

def calculate_urgency(submission_deadline):
    if not submission_deadline:
        return "normal"
    dl = submission_deadline.replace(tzinfo=None) if submission_deadline.tzinfo else submission_deadline
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    diff = dl - now
    if diff.total_seconds() < 0:
        return "overdue"
    days = diff.total_seconds() / 86400.0
    if days <= 1:
        return "today"
    elif days <= 3:
        return "within_3_days"
    elif days <= 7:
        return "within_7_days"
    return "future"

@assignments_bp.route("", methods=["GET"])
@token_required
def get_assignments(current_user):
    query = Assignment.query.filter_by(user_id=current_user.id)

    # Filter by urgency
    urgency_filter = request.args.get("urgency")
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    today_end = datetime(now.year, now.month, now.day) + timedelta(days=1)

    if urgency_filter == "overdue":
        query = query.filter(Assignment.submission_deadline < now, Assignment.status != "Completed")
    elif urgency_filter == "today":
        query = query.filter(Assignment.submission_deadline >= now, Assignment.submission_deadline < today_end)
    elif urgency_filter == "within_3_days":
        query = query.filter(Assignment.submission_deadline >= now, Assignment.submission_deadline <= now + timedelta(days=3))
    elif urgency_filter == "within_7_days":
        query = query.filter(Assignment.submission_deadline >= now, Assignment.submission_deadline <= now + timedelta(days=7))

    # Filter by status
    status = request.args.get("status")
    if status:
        query = query.filter(Assignment.status == status)

    # Filter by subject
    subject = request.args.get("subject")
    if subject:
        query = query.filter(Assignment.subject == subject)

    # Search
    search = request.args.get("search", "").strip()
    if search:
        query = query.filter((Assignment.title.ilike(f"%{search}%")) | (Assignment.description.ilike(f"%{search}%")))

    # Sort
    sort_by = request.args.get("sort", "deadline").lower()
    if sort_by == "priority":
        priority_order = db.case(
            (Assignment.priority == "Critical", 1),
            (Assignment.priority == "High", 2),
            (Assignment.priority == "Medium", 3),
            else_=4
        )
        query = query.order_by(priority_order)
    elif sort_by == "created":
        query = query.order_by(Assignment.created_at.desc())
    else:
        query = query.order_by(Assignment.submission_deadline.asc())

    assignments = query.all()
    result = []
    for a in assignments:
        item = a.to_dict()
        item["urgency"] = calculate_urgency(a.submission_deadline)
        result.append(item)
    return success_response(result)

@assignments_bp.route("", methods=["POST"])
@token_required
def create_assignment(current_user):
    data = request.get_json() or {}
    title = (data.get("title") or "").strip()
    subject = (data.get("subject") or "").strip()
    deadline_str = data.get("submission_deadline")

    if not title:
        return error_response("Assignment title is required", status_code=400)
    if not subject:
        return error_response("Subject is required", status_code=400)
    if not deadline_str:
        return error_response("Submission deadline is required", status_code=400)

    deadline = parse_iso_datetime(deadline_str)
    if not deadline:
        return error_response("Invalid submission deadline date format", status_code=400)

    difficulty = data.get("difficulty", "Medium")
    if difficulty not in ["Easy", "Medium", "Hard"]:
        difficulty = "Medium"

    priority = data.get("priority", "High")
    if priority not in ["Critical", "High", "Medium", "Low"]:
        priority = "High"

    assignment = Assignment(
        user_id=current_user.id,
        title=title,
        subject=subject,
        description=data.get("description", "").strip(),
        submission_deadline=deadline,
        difficulty=difficulty,
        priority=priority,
        status="Pending",
        completion_percentage=int(data.get("completion_percentage", 0) or 0)
    )
    db.session.add(assignment)
    db.session.flush()

    # Add subtasks if provided
    subtasks_data = data.get("subtasks", [])
    for idx, st_data in enumerate(subtasks_data):
        st_title = st_data if isinstance(st_data, str) else st_data.get("title", "")
        if st_title and st_title.strip():
            st = Subtask(
                assignment_id=assignment.id,
                title=st_title.strip(),
                is_completed=bool(st_data.get("is_completed", False)) if isinstance(st_data, dict) else False,
                order_index=idx
            )
            db.session.add(st)

    db.session.commit()
    res = assignment.to_dict()
    res["urgency"] = calculate_urgency(assignment.submission_deadline)
    return success_response(res, message="Assignment created successfully", status_code=201)

@assignments_bp.route("/<int:assignment_id>", methods=["GET"])
@token_required
def get_assignment(current_user, assignment_id):
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment or assignment.user_id != current_user.id:
        return error_response("Assignment not found", status_code=404)
    res = assignment.to_dict()
    res["urgency"] = calculate_urgency(assignment.submission_deadline)
    return success_response(res)

@assignments_bp.route("/<int:assignment_id>", methods=["PUT"])
@token_required
def update_assignment(current_user, assignment_id):
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment or assignment.user_id != current_user.id:
        return error_response("Assignment not found", status_code=404)

    data = request.get_json() or {}
    if "title" in data:
        t = data["title"].strip()
        if not t:
            return error_response("Title cannot be empty", status_code=400)
        assignment.title = t

    if "subject" in data:
        s = data["subject"].strip()
        if not s:
            return error_response("Subject cannot be empty", status_code=400)
        assignment.subject = s

    if "description" in data:
        assignment.description = data["description"]

    if "submission_deadline" in data:
        dl = parse_iso_datetime(data["submission_deadline"])
        if dl:
            assignment.submission_deadline = dl

    if "difficulty" in data and data["difficulty"] in ["Easy", "Medium", "Hard"]:
        assignment.difficulty = data["difficulty"]

    if "priority" in data and data["priority"] in ["Critical", "High", "Medium", "Low"]:
        assignment.priority = data["priority"]

    if "status" in data and data["status"] in ["Pending", "In Progress", "Completed"]:
        assignment.status = data["status"]
        if assignment.status == "Completed":
            assignment.completion_percentage = 100

    if "completion_percentage" in data:
        pct = max(0, min(100, int(data["completion_percentage"] or 0)))
        assignment.completion_percentage = pct
        if pct == 100:
            assignment.status = "Completed"
        elif pct > 0 and assignment.status == "Pending":
            assignment.status = "In Progress"

    db.session.commit()
    res = assignment.to_dict()
    res["urgency"] = calculate_urgency(assignment.submission_deadline)
    return success_response(res, message="Assignment updated successfully")

@assignments_bp.route("/<int:assignment_id>", methods=["DELETE"])
@token_required
def delete_assignment(current_user, assignment_id):
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment or assignment.user_id != current_user.id:
        return error_response("Assignment not found", status_code=404)

    db.session.delete(assignment)
    db.session.commit()
    return success_response(message="Assignment deleted successfully")

@assignments_bp.route("/<int:assignment_id>/progress", methods=["PATCH"])
@token_required
def update_progress(current_user, assignment_id):
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment or assignment.user_id != current_user.id:
        return error_response("Assignment not found", status_code=404)

    data = request.get_json() or {}
    pct = max(0, min(100, int(data.get("completion_percentage", 0))))
    assignment.completion_percentage = pct
    if pct == 100:
        assignment.status = "Completed"
    elif pct > 0:
        assignment.status = "In Progress"
    else:
        assignment.status = "Pending"

    db.session.commit()
    res = assignment.to_dict()
    res["urgency"] = calculate_urgency(assignment.submission_deadline)
    return success_response(res)

@assignments_bp.route("/<int:assignment_id>/subtasks", methods=["POST"])
@token_required
def add_assignment_subtask(current_user, assignment_id):
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment or assignment.user_id != current_user.id:
        return error_response("Assignment not found", status_code=404)

    data = request.get_json() or {}
    title = (data.get("title") or "").strip()
    if not title:
        return error_response("Subtask title is required", status_code=400)

    subtask = Subtask(
        assignment_id=assignment.id,
        title=title,
        is_completed=False,
        order_index=len(assignment.subtasks)
    )
    db.session.add(subtask)
    db.session.commit()
    return success_response(subtask.to_dict(), message="Subtask added", status_code=201)
