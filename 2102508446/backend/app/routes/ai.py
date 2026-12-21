from datetime import datetime, timezone
from flask import Blueprint, request
from app.models import db, Task, Assignment, Subtask
from app.utils.auth import token_required
from app.utils.responses import success_response, error_response
from app.utils.validators import parse_iso_datetime
from app.routes.assignments import calculate_urgency
from app.ai.factory import get_ai_provider

ai_bp = Blueprint("ai", __name__, url_prefix="/api/ai")

@ai_bp.route("/extract-task", methods=["POST"])
@token_required
def extract_task(current_user):
    data = request.get_json() or {}
    text = (data.get("text") or "").strip()
    if not text:
        return error_response("Please enter a natural language task description", status_code=400)

    now = datetime.now(timezone.utc)
    ref_date_str = now.strftime("%Y-%m-%d")
    weekday_str = now.strftime("%A")
    user_tz = "Asia/Kolkata"
    if current_user.settings and hasattr(current_user.settings, 'timezone') and current_user.settings.timezone:
        user_tz = current_user.settings.timezone

    provider = get_ai_provider()

    try:
        extracted = provider.extract_task(
            text,
            reference_date=ref_date_str,
            weekday=weekday_str,
            timezone=user_tz
        )
        return success_response(extracted, message="Task details extracted successfully")
    except ValueError as ve:
        return error_response(str(ve), status_code=400)
    except Exception as e:
        return error_response(f"AI service error: {str(e)}", status_code=500)

@ai_bp.route("/recommend-priority", methods=["POST"])
@token_required
def recommend_priority(current_user):
    data = request.get_json() or {}
    task_id = data.get("task_id")

    if task_id:
        task = db.session.get(Task, task_id)
        if not task or task.user_id != current_user.id:
            return error_response("Task not found", status_code=404)
        task_data = task.to_dict()
    else:
        task_data = {
            "title": data.get("title", ""),
            "subject": data.get("subject", "General"),
            "deadline": data.get("deadline"),
            "estimated_duration": data.get("estimated_duration", 60),
            "priority": data.get("priority", "Medium"),
            "status": data.get("status", "Pending")
        }

    # Deterministic urgency baseline
    deadline_dt = parse_iso_datetime(task_data.get("deadline"))
    baseline_urgency = calculate_urgency(deadline_dt) if deadline_dt else "normal"

    provider = get_ai_provider()
    try:
        recommendation = provider.recommend_priority(task_data, baseline_urgency=baseline_urgency)
        recommendation["baseline_urgency"] = baseline_urgency
        return success_response(recommendation)
    except Exception as e:
        # Fallback to deterministic calculation if AI key is missing or call fails
        fallback_prio = "Critical" if baseline_urgency in ["overdue", "today"] else ("High" if baseline_urgency == "within_3_days" else "Medium")
        return success_response({
            "recommended_priority": fallback_prio,
            "reason": f"Deterministic baseline calculation: deadline is {baseline_urgency.replace('_', ' ')}.",
            "suggested_next_action": "Review assignment requirements, set a focus block, and outline initial milestones.",
            "baseline_urgency": baseline_urgency,
            "note": f"AI enhancement fallback ({str(e)})"
        })

@ai_bp.route("/breakdown-assignment", methods=["POST"])
@token_required
def breakdown_assignment(current_user):
    data = request.get_json() or {}
    assignment_id = data.get("assignment_id")
    if not assignment_id:
        return error_response("Assignment ID is required", status_code=400)

    assignment = db.session.get(Assignment, assignment_id)
    if not assignment or assignment.user_id != current_user.id:
        return error_response("Assignment not found", status_code=404)

    provider = get_ai_provider()
    try:
        subtasks = provider.breakdown_assignment(assignment.to_dict())
        return success_response({
            "assignment_id": assignment.id,
            "title": assignment.title,
            "subtasks": subtasks
        })
    except Exception as e:
        # Graceful deterministic fallback
        fallback_subtasks = [
            f"Step 1: Review {assignment.title} requirements and rubric",
            "Step 2: Collect references and initial research materials",
            "Step 3: Draft initial structure and core solution",
            "Step 4: Verify and test work against assignment criteria",
            "Step 5: Final review and export submission file"
        ]
        return success_response({
            "assignment_id": assignment.id,
            "title": assignment.title,
            "subtasks": fallback_subtasks,
            "note": f"AI breakdown fallback ({str(e)})"
        })

@ai_bp.route("/breakdown-assignment/apply", methods=["POST"])
@token_required
def apply_breakdown(current_user):
    data = request.get_json() or {}
    assignment_id = data.get("assignment_id")
    subtasks_list = data.get("subtasks", [])

    if not assignment_id or not isinstance(subtasks_list, list):
        return error_response("Invalid assignment ID or subtasks payload", status_code=400)

    assignment = db.session.get(Assignment, assignment_id)
    if not assignment or assignment.user_id != current_user.id:
        return error_response("Assignment not found", status_code=404)

    start_idx = len(assignment.subtasks)
    added_subtasks = []
    for idx, st_title in enumerate(subtasks_list):
        if str(st_title).strip():
            st = Subtask(
                assignment_id=assignment.id,
                title=str(st_title).strip(),
                is_completed=False,
                order_index=start_idx + idx
            )
            db.session.add(st)
            added_subtasks.append(st)

    db.session.commit()
    res = assignment.to_dict()
    res["urgency"] = calculate_urgency(assignment.submission_deadline)
    return success_response(res, message=f"Added {len(added_subtasks)} subtasks from AI breakdown")

@ai_bp.route("/daily-summary", methods=["GET"])
@token_required
def get_daily_summary(current_user):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    tasks = Task.query.filter_by(user_id=current_user.id).all()
    assignments = Assignment.query.filter_by(user_id=current_user.id).all()

    completed = sum(1 for t in tasks if t.status == "Completed")
    pending = sum(1 for t in tasks if t.status != "Completed")
    overdue = sum(1 for t in tasks if t.deadline and (t.deadline.replace(tzinfo=None) if t.deadline.tzinfo else t.deadline) < now and t.status != "Completed")
    overdue += sum(1 for a in assignments if a.submission_deadline and (a.submission_deadline.replace(tzinfo=None) if a.submission_deadline.tzinfo else a.submission_deadline) < now and a.status != "Completed")

    upcoming = sum(1 for a in assignments if a.status != "Completed" and a.submission_deadline and (a.submission_deadline.replace(tzinfo=None) if a.submission_deadline.tzinfo else a.submission_deadline) >= now)

    pending_items = [f"{t.title} ({t.subject})" for t in tasks if t.status != "Completed"][:5]

    context = {
        "current_date": now.strftime("%A, %B %d, %Y"),
        "completed_tasks": completed,
        "pending_tasks": pending,
        "overdue_count": overdue,
        "upcoming_count": upcoming,
        "pending_items_summary": ", ".join(pending_items) if pending_items else "None"
    }

    provider = get_ai_provider()
    try:
        summary = provider.generate_daily_summary(context)
        return success_response(summary)
    except Exception as e:
        # Fallback summary
        fallback_headline = f"{overdue} Overdue, {upcoming} Upcoming Items" if overdue > 0 else f"{pending} Pending Items"
        return success_response({
            "headline": fallback_headline,
            "motivational_quote": "The secret of getting ahead is getting started. — Mark Twain",
            "key_priorities": pending_items if pending_items else ["All tasks up to date!"],
            "recommended_actions": ["Review highest priority assignments", "Take short scheduled breaks"],
            "summary_text": f"You currently have {completed} completed tasks and {pending} pending tasks in your workspace."
        })
