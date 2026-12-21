from datetime import datetime, timezone, timedelta
from flask import Blueprint
from app.models import db, Task, Assignment
from app.utils.auth import token_required
from app.utils.responses import success_response
from app.routes.assignments import calculate_urgency

dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/api/dashboard")

@dashboard_bp.route("/stats", methods=["GET"])
@token_required
def get_dashboard_stats(current_user):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    today_start = datetime(now.year, now.month, now.day)
    today_end = today_start + timedelta(days=1)
    seven_days_later = now + timedelta(days=7)

    # Task queries
    user_tasks = Task.query.filter_by(user_id=current_user.id).all()
    total_tasks = len(user_tasks)
    completed_tasks = sum(1 for t in user_tasks if t.status == "Completed")
    pending_tasks = sum(1 for t in user_tasks if t.status != "Completed")
    overdue_tasks = sum(1 for t in user_tasks if t.deadline and (t.deadline.replace(tzinfo=None) if t.deadline.tzinfo else t.deadline) < now and t.status != "Completed")

    # Assignment queries
    user_assignments = Assignment.query.filter_by(user_id=current_user.id).all()
    upcoming_assignments = [
        a for a in user_assignments
        if a.status != "Completed" and a.submission_deadline and (a.submission_deadline.replace(tzinfo=None) if a.submission_deadline.tzinfo else a.submission_deadline) <= seven_days_later
    ]
    overdue_assignments = [
        a for a in user_assignments
        if a.status != "Completed" and a.submission_deadline and (a.submission_deadline.replace(tzinfo=None) if a.submission_deadline.tzinfo else a.submission_deadline) < now
    ]

    # Today's tasks (deadline is today or in-progress)
    today_tasks = [
        t.to_dict() for t in user_tasks
        if (t.deadline and today_start <= (t.deadline.replace(tzinfo=None) if t.deadline.tzinfo else t.deadline) < today_end) or (t.status == "In Progress")
    ]

    # Upcoming deadlines (both tasks and assignments combined, sorted by deadline)
    upcoming_deadlines = []
    for t in user_tasks:
        t_dl = t.deadline.replace(tzinfo=None) if (t.deadline and t.deadline.tzinfo) else t.deadline
        if t.status != "Completed" and t_dl and t_dl >= now:
            upcoming_deadlines.append({
                "id": t.id,
                "type": "task",
                "title": t.title,
                "subject": t.subject,
                "deadline": t_dl.isoformat(),
                "priority": t.priority,
                "status": t.status
            })
    for a in user_assignments:
        a_dl = a.submission_deadline.replace(tzinfo=None) if (a.submission_deadline and a.submission_deadline.tzinfo) else a.submission_deadline
        if a.status != "Completed" and a_dl and a_dl >= now:
            upcoming_deadlines.append({
                "id": a.id,
                "type": "assignment",
                "title": a.title,
                "subject": a.subject,
                "deadline": a_dl.isoformat(),
                "priority": a.priority,
                "status": a.status,
                "urgency": calculate_urgency(a.submission_deadline)
            })
    upcoming_deadlines.sort(key=lambda x: x["deadline"])
    upcoming_deadlines = upcoming_deadlines[:6]

    # Recently added assignments
    recent_assignments = sorted(user_assignments, key=lambda a: a.created_at, reverse=True)[:5]

    # Priority distribution for pending tasks
    priority_dist = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    for t in user_tasks:
        if t.status != "Completed":
            priority_dist[t.priority] = priority_dist.get(t.priority, 0) + 1

    # Subject distribution
    subject_dist = {}
    for t in user_tasks:
        subj = t.subject or "General"
        subject_dist[subj] = subject_dist.get(subj, 0) + 1
    for a in user_assignments:
        subj = a.subject or "General"
        subject_dist[subj] = subject_dist.get(subj, 0) + 1

    # Weekly completion chart (last 7 days)
    weekly_chart = []
    for i in range(6, -1, -1):
        day_date = today_start - timedelta(days=i)
        next_day = day_date + timedelta(days=1)
        day_label = day_date.strftime("%a") # Mon, Tue, etc.
        completed_on_day = sum(
            1 for t in user_tasks
            if t.status == "Completed" and t.updated_at and day_date <= t.updated_at < next_day
        )
        weekly_chart.append({
            "day": day_label,
            "date": day_date.strftime("%b %d"),
            "completed": completed_on_day
        })

    # AI daily suggestion prompt heuristic baseline
    daily_suggestion = "Stay focused! Tackle your highest priority assignments first and take a 10-minute break after every 50 minutes of deep study."
    if overdue_tasks > 0 or len(overdue_assignments) > 0:
        daily_suggestion = f"You have {overdue_tasks + len(overdue_assignments)} overdue items. Consider clearing those first before starting new study modules."
    elif len(upcoming_assignments) > 0:
        daily_suggestion = f"You have {len(upcoming_assignments)} assignment(s) due within the next 7 days. Plan 1-2 hours today to make steady progress."

    return success_response({
        "stats": {
            "total_tasks": total_tasks,
            "completed_tasks": completed_tasks,
            "pending_tasks": pending_tasks,
            "overdue_tasks": overdue_tasks,
            "total_assignments": len(user_assignments),
            "upcoming_assignments_count": len(upcoming_assignments),
            "overdue_assignments_count": len(overdue_assignments),
            "completion_rate": round((completed_tasks / total_tasks * 100) if total_tasks > 0 else 0, 1)
        },
        "today_tasks": today_tasks,
        "upcoming_deadlines": upcoming_deadlines,
        "recently_added_assignments": [a.to_dict() for a in recent_assignments],
        "priority_distribution": [{"name": k, "value": v} for k, v in priority_dist.items()],
        "subject_distribution": [{"subject": k, "count": v} for k, v in subject_dist.items()],
        "weekly_productivity": weekly_chart,
        "daily_suggestion": daily_suggestion
    })
