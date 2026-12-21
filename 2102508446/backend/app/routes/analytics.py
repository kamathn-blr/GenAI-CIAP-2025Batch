from datetime import datetime, timezone, timedelta
from flask import Blueprint
from app.models import Task, Assignment
from app.utils.auth import token_required
from app.utils.responses import success_response

analytics_bp = Blueprint("analytics", __name__, url_prefix="/api/analytics")

@analytics_bp.route("/overview", methods=["GET"])
@token_required
def get_analytics(current_user):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    tasks = Task.query.filter_by(user_id=current_user.id).all()
    assignments = Assignment.query.filter_by(user_id=current_user.id).all()

    total_tasks = len(tasks)
    completed_tasks = sum(1 for t in tasks if t.status == "Completed")
    pending_tasks = sum(1 for t in tasks if t.status != "Completed")
    overdue_tasks = sum(1 for t in tasks if t.deadline and (t.deadline.replace(tzinfo=None) if t.deadline.tzinfo else t.deadline) < now and t.status != "Completed")

    total_assignments = len(assignments)
    completed_assignments = sum(1 for a in assignments if a.status == "Completed")
    pending_assignments = total_assignments - completed_assignments

    completion_rate = round((completed_tasks / total_tasks * 100) if total_tasks > 0 else 0, 1)

    # Subject-wise workload
    subject_map = {}
    for t in tasks:
        s = t.subject or "General"
        if s not in subject_map:
            subject_map[s] = {"subject": s, "tasks": 0, "completed": 0, "assignments": 0}
        subject_map[s]["tasks"] += 1
        if t.status == "Completed":
            subject_map[s]["completed"] += 1

    for a in assignments:
        s = a.subject or "General"
        if s not in subject_map:
            subject_map[s] = {"subject": s, "tasks": 0, "completed": 0, "assignments": 0}
        subject_map[s]["assignments"] += 1

    # Priority distribution
    priority_counts = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    for t in tasks:
        priority_counts[t.priority] = priority_counts.get(t.priority, 0) + 1

    # Weekly completion trend (Last 4 weeks)
    weekly_trends = []
    for w in range(3, -1, -1):
        week_end = now - timedelta(days=w * 7)
        week_start = week_end - timedelta(days=7)
        w_completed = sum(1 for t in tasks if t.status == "Completed" and t.updated_at and week_start <= (t.updated_at.replace(tzinfo=None) if t.updated_at.tzinfo else t.updated_at) < week_end)
        w_created = sum(1 for t in tasks if t.created_at and week_start <= (t.created_at.replace(tzinfo=None) if t.created_at.tzinfo else t.created_at) < week_end)
        weekly_trends.append({
            "week": f"Week {4 - w}",
            "completed": w_completed,
            "created": w_created
        })

    # Daily breakdown for last 7 days
    today_start = datetime(now.year, now.month, now.day)
    daily_productivity = []
    for i in range(6, -1, -1):
        day_date = today_start - timedelta(days=i)
        next_day = day_date + timedelta(days=1)
        completed_count = sum(1 for t in tasks if t.status == "Completed" and t.updated_at and day_date <= (t.updated_at.replace(tzinfo=None) if t.updated_at.tzinfo else t.updated_at) < next_day)
        daily_productivity.append({
            "day": day_date.strftime("%a"),
            "date": day_date.strftime("%b %d"),
            "completed": completed_count
        })

    return success_response({
        "metrics": {
            "total_tasks": total_tasks,
            "completed_tasks": completed_tasks,
            "pending_tasks": pending_tasks,
            "overdue_tasks": overdue_tasks,
            "total_assignments": total_assignments,
            "completed_assignments": completed_assignments,
            "pending_assignments": pending_assignments,
            "completion_rate": completion_rate
        },
        "subject_workload": list(subject_map.values()),
        "priority_distribution": [{"priority": k, "count": v} for k, v in priority_counts.items()],
        "weekly_trends": weekly_trends,
        "daily_productivity": daily_productivity
    })
