from datetime import datetime, timezone
from flask import Blueprint, request
from app.models import Task, Assignment, StudySession
from app.utils.auth import token_required
from app.utils.responses import success_response
from app.routes.assignments import calculate_urgency

calendar_bp = Blueprint("calendar", __name__, url_prefix="/api/calendar")

@calendar_bp.route("/events", methods=["GET"])
@token_required
def get_calendar_events(current_user):
    year = request.args.get("year", type=int)
    month = request.args.get("month", type=int)

    tasks = Task.query.filter_by(user_id=current_user.id).all()
    assignments = Assignment.query.filter_by(user_id=current_user.id).all()
    sessions = StudySession.query.filter_by(user_id=current_user.id).all()

    events = []

    # Map priority to colors
    priority_colors = {
        "Critical": "#ef4444", # red
        "High": "#f97316",     # orange
        "Medium": "#6366f1",   # indigo
        "Low": "#10b981"       # green
    }

    for t in tasks:
        if t.deadline:
            t_dt = t.deadline.replace(tzinfo=None) if t.deadline.tzinfo else t.deadline
            if (not year or t_dt.year == year) and (not month or t_dt.month == month):
                events.append({
                    "id": f"task-{t.id}",
                    "item_id": t.id,
                    "type": "task",
                    "title": t.title,
                    "subject": t.subject,
                    "date": t_dt.strftime("%Y-%m-%d"),
                    "time": t_dt.strftime("%H:%M") if "T" in t.deadline.isoformat() else None,
                    "priority": t.priority,
                    "status": t.status,
                    "color": priority_colors.get(t.priority, "#6366f1")
                })

    for a in assignments:
        if a.submission_deadline:
            a_dt = a.submission_deadline.replace(tzinfo=None) if a.submission_deadline.tzinfo else a.submission_deadline
            if (not year or a_dt.year == year) and (not month or a_dt.month == month):
                events.append({
                    "id": f"assignment-{a.id}",
                    "item_id": a.id,
                    "type": "assignment",
                    "title": a.title,
                    "subject": a.subject,
                    "date": a_dt.strftime("%Y-%m-%d"),
                    "time": a_dt.strftime("%H:%M") if "T" in a.submission_deadline.isoformat() else None,
                    "priority": a.priority,
                    "status": a.status,
                    "urgency": calculate_urgency(a.submission_deadline),
                    "color": "#dc2626" if a.priority == "Critical" else ("#ea580c" if a.priority == "High" else "#8b5cf6")
                })

    for s in sessions:
        if s.date_str:
            events.append({
                "id": f"session-{s.id}",
                "item_id": s.id,
                "type": "study_session",
                "title": f"Study: {s.subject}",
                "subject": s.subject,
                "date": s.date_str,
                "time": s.start_time,
                "priority": "Medium",
                "status": "Completed" if s.is_completed else "Pending",
                "color": "#059669"
            })

    events.sort(key=lambda x: x["date"])
    return success_response(events)
