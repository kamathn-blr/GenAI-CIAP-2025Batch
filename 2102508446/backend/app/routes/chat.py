from datetime import datetime, timezone
from flask import Blueprint, request
from app.models import db, ChatMessage, Task, Assignment
from app.utils.auth import token_required
from app.utils.responses import success_response, error_response
from app.ai.factory import get_ai_provider

chat_bp = Blueprint("chat", __name__, url_prefix="/api/chat")

@chat_bp.route("/history", methods=["GET"])
@token_required
def get_chat_history(current_user):
    messages = ChatMessage.query.filter_by(user_id=current_user.id).order_by(ChatMessage.created_at.asc()).all()
    return success_response([m.to_dict() for m in messages])

@chat_bp.route("/message", methods=["POST"])
@token_required
def send_chat_message(current_user):
    data = request.get_json() or {}
    user_text = (data.get("message") or "").strip()
    if not user_text:
        return error_response("Message cannot be empty", status_code=400)

    # Save user message to database
    user_msg = ChatMessage(
        user_id=current_user.id,
        role="user",
        content=user_text
    )
    db.session.add(user_msg)
    db.session.flush()

    # Collect actual real database context for grounding
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    tasks = Task.query.filter_by(user_id=current_user.id).all()
    assignments = Assignment.query.filter_by(user_id=current_user.id).all()

    completed_tasks = sum(1 for t in tasks if t.status == "Completed")
    pending_tasks = sum(1 for t in tasks if t.status != "Completed")
    overdue_tasks = sum(1 for t in tasks if t.deadline and (t.deadline.replace(tzinfo=None) if t.deadline.tzinfo else t.deadline) < now and t.status != "Completed")
    overdue_assignments = sum(1 for a in assignments if a.submission_deadline and (a.submission_deadline.replace(tzinfo=None) if a.submission_deadline.tzinfo else a.submission_deadline) < now and a.status != "Completed")

    user_tz = "Asia/Kolkata"
    if current_user.settings and hasattr(current_user.settings, 'timezone') and current_user.settings.timezone:
        user_tz = current_user.settings.timezone

    db_context = {
        "current_date": now.strftime("%A, %B %d, %Y"),
        "weekday": now.strftime("%A"),
        "timezone": user_tz,
        "total_tasks": len(tasks),
        "pending_tasks": pending_tasks,
        "completed_tasks": completed_tasks,
        "overdue_tasks_count": overdue_tasks,
        "overdue_assignments_count": overdue_assignments,
        "tasks": [t.to_dict() for t in tasks],
        "assignments": [a.to_dict() for a in assignments]
    }

    # Fetch recent history
    history_messages = ChatMessage.query.filter_by(user_id=current_user.id).order_by(ChatMessage.created_at.asc()).all()
    history = [m.to_dict() for m in history_messages]

    provider = get_ai_provider()
    try:
        assistant_reply = provider.chat(history, user_text, db_context)
    except Exception as e:
        # Provide factual grounded answers from real DB data if key is missing or error occurs
        err_str = str(e)
        assistant_reply = (
            f"**Database Status** (Authenticated User):\n\n"
            f"- **Pending Tasks**: {pending_tasks}\n"
            f"- **Overdue Tasks**: {overdue_tasks}\n"
            f"- **Overdue Coursework**: {overdue_assignments}\n"
            f"- **Completed Tasks**: {completed_tasks}\n"
            f"- **Tracked Assignments**: {len(assignments)}\n\n"
            f"*AI Note*: {err_str}"
        )

    # Save assistant message to database
    assistant_msg = ChatMessage(
        user_id=current_user.id,
        role="assistant",
        content=assistant_reply
    )
    db.session.add(assistant_msg)
    db.session.commit()

    return success_response({
        "user_message": user_msg.to_dict(),
        "assistant_message": assistant_msg.to_dict()
    })

@chat_bp.route("/history", methods=["DELETE"])
@token_required
def clear_chat_history(current_user):
    ChatMessage.query.filter_by(user_id=current_user.id).delete()
    db.session.commit()
    return success_response(message="Chat history cleared")
