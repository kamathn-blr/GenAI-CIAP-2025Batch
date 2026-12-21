import csv
from datetime import datetime, timedelta, timezone
from io import StringIO
from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_authorized_project, get_current_user
from app.database.session import get_db
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.team import TeamMember
from app.models.user import User
from app.services.project_service import _ensure_aware, compute_project_stats
from app.utils.pdf_export import build_project_report_pdf

router = APIRouter(prefix="/reports", tags=["Reports & Analytics"])


def _user_accessible_project_ids(db: Session, user_id: str) -> List[str]:
    team_ids = [
        tm.team_id
        for tm in db.query(TeamMember).filter(TeamMember.user_id == user_id).all()
    ]
    pm_ids = [
        pm.project_id
        for pm in db.query(ProjectMember).filter(ProjectMember.user_id == user_id).all()
    ]
    if not team_ids and not pm_ids:
        return []
    rows = (
        db.query(Project.id)
        .filter(
            (Project.team_id.in_(team_ids) if team_ids else False)
            | (Project.id.in_(pm_ids) if pm_ids else False)
        )
        .all()
    )
    return [r[0] for r in rows]


@router.get("/dashboard")
def dashboard_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project_ids = _user_accessible_project_ids(db, current_user.id)
    now = datetime.now(timezone.utc)

    projects = db.query(Project).filter(Project.id.in_(project_ids)).all() if project_ids else []
    tasks = (
        db.query(Task)
        .options(joinedload(Task.project), joinedload(Task.assignee))
        .filter(Task.project_id.in_(project_ids))
        .all()
        if project_ids
        else []
    )

    my_tasks = [t for t in tasks if t.assigned_to == current_user.id]
    completed_tasks = [t for t in tasks if t.status == "Completed"]
    overdue_tasks = [
        t
        for t in tasks
        if t.deadline and t.status != "Completed" and _ensure_aware(t.deadline) < now
    ]

    status_counts = {
        "To Do": sum(1 for t in tasks if t.status == "To Do"),
        "In Progress": sum(1 for t in tasks if t.status == "In Progress"),
        "In Review": sum(1 for t in tasks if t.status == "In Review"),
        "Completed": len(completed_tasks),
    }

    # Weekly productivity (last 7 days completed vs created)
    weekly_productivity = []
    for offset in range(6, -1, -1):
        day = (now - timedelta(days=offset)).date()
        created_cnt = sum(1 for t in tasks if _ensure_aware(t.created_at).date() == day)
        completed_cnt = sum(
            1 for t in tasks if t.completed_at and _ensure_aware(t.completed_at).date() == day
        )
        weekly_productivity.append(
            {
                "day": day.strftime("%a"),
                "date": day.isoformat(),
                "created": created_cnt,
                "completed": completed_cnt,
            }
        )

    project_progress = []
    for p in projects[:8]:
        st = compute_project_stats(db, p.id)
        project_progress.append(
            {
                "project_id": p.id,
                "name": p.name,
                "status": p.status,
                "completion": st.completion_percentage,
                "total_tasks": st.total_tasks,
                "completed_tasks": st.completed_tasks,
            }
        )

    upcoming_deadlines = sorted(
        [t for t in tasks if t.deadline and t.status != "Completed"],
        key=lambda x: _ensure_aware(x.deadline),
    )[:8]

    return {
        "kpis": {
            "total_projects": len(projects),
            "active_projects": sum(1 for p in projects if p.status == "Active"),
            "tasks_assigned_to_me": len([t for t in my_tasks if t.status != "Completed"]),
            "completed_tasks": len(completed_tasks),
            "overdue_tasks": len(overdue_tasks),
            "total_tasks": len(tasks),
        },
        "status_distribution": [
            {"name": k, "value": v} for k, v in status_counts.items()
        ],
        "weekly_productivity": weekly_productivity,
        "project_progress": project_progress,
        "upcoming_deadlines": [
            {
                "id": t.id,
                "title": t.title,
                "project_id": t.project_id,
                "project_name": t.project.name if t.project else "",
                "priority": t.priority,
                "status": t.status,
                "deadline": t.deadline.isoformat() if t.deadline else None,
                "is_overdue": _ensure_aware(t.deadline) < now if t.deadline else False,
                "assignee_name": t.assignee.full_name if t.assignee else "Unassigned",
            }
            for t in upcoming_deadlines
        ],
    }


def _build_project_report_payload(db: Session, project: Project) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    stats = compute_project_stats(db, project.id)
    tasks = (
        db.query(Task)
        .options(joinedload(Task.assignee))
        .filter(Task.project_id == project.id)
        .all()
    )
    team_members = (
        db.query(TeamMember)
        .options(joinedload(TeamMember.user))
        .filter(TeamMember.team_id == project.team_id)
        .all()
    )

    member_map: Dict[str, Dict[str, Any]] = {}
    for tm in team_members:
        member_map[tm.user_id] = {
            "user_id": tm.user_id,
            "name": tm.user.full_name,
            "role": tm.role,
            "total_tasks": 0,
            "completed_tasks": 0,
            "pending_tasks": 0,
            "overdue_tasks": 0,
            "estimated_hours": 0.0,
        }

    unassigned_count = 0
    for t in tasks:
        is_overdue = bool(t.deadline and t.status != "Completed" and _ensure_aware(t.deadline) < now)
        if t.assigned_to and t.assigned_to in member_map:
            entry = member_map[t.assigned_to]
            entry["total_tasks"] += 1
            if t.status == "Completed":
                entry["completed_tasks"] += 1
            else:
                entry["pending_tasks"] += 1
            if is_overdue:
                entry["overdue_tasks"] += 1
            entry["estimated_hours"] += float(t.estimated_effort_hours or 0)
        else:
            unassigned_count += 1

    overdue_list = [
        {
            "id": t.id,
            "title": t.title,
            "priority": t.priority,
            "deadline": t.deadline.isoformat() if t.deadline else None,
            "assignee": t.assignee.full_name if t.assignee else "Unassigned",
            "days_overdue": max(1, (now.date() - _ensure_aware(t.deadline).date()).days) if t.deadline else 0,
        }
        for t in tasks
        if t.deadline and t.status != "Completed" and _ensure_aware(t.deadline) < now
    ]

    # Deterministic baseline risk flags derived from real DB metrics
    risks = []
    if len(overdue_list) > 0:
        risks.append(
            {
                "title": f"{len(overdue_list)} Overdue Task(s)",
                "severity": "High" if len(overdue_list) >= 2 else "Medium",
                "description": "Tasks have passed their scheduled deadline without completion.",
                "recommendation": "Review blockers and rebalance overdue tasks immediately.",
            }
        )
    if unassigned_count > 0:
        risks.append(
            {
                "title": f"{unassigned_count} Unassigned Task(s)",
                "severity": "Medium",
                "description": "Tasks without an owner risk falling behind schedule.",
                "recommendation": "Use AI Task Assignment or assign owners manually.",
            }
        )
    high_pending = [t for t in tasks if t.priority in ("High", "Critical") and t.status != "Completed"]
    if high_pending:
        risks.append(
            {
                "title": f"{len(high_pending)} High/Critical Priority Task(s) Pending",
                "severity": "High",
                "description": "Key deliverables remain incomplete.",
                "recommendation": "Prioritize critical-path items in the next sprint.",
            }
        )

    return {
        "project_id": project.id,
        "project_name": project.name,
        "description": project.description,
        "category": project.category,
        "status": project.status,
        "priority": project.priority,
        "start_date": project.start_date.isoformat() if project.start_date else None,
        "deadline": project.deadline.isoformat() if project.deadline else None,
        "completion_percentage": stats.completion_percentage,
        "stats": stats.model_dump(),
        "member_breakdown": list(member_map.values()),
        "overdue_tasks": overdue_list,
        "risks": risks,
        "tasks": [
            {
                "id": t.id,
                "title": t.title,
                "status": t.status,
                "priority": t.priority,
                "assignee": t.assignee.full_name if t.assignee else "Unassigned",
                "deadline": t.deadline.isoformat() if t.deadline else None,
                "estimated_effort_hours": t.estimated_effort_hours,
            }
            for t in tasks
        ],
    }


@router.get("/project/{project_id}")
def project_report(
    project_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project, _ = get_authorized_project(db, project_id, current_user.id)
    return _build_project_report_payload(db, project)


@router.get("/project/{project_id}/export/csv")
def export_project_csv(
    project_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project, _ = get_authorized_project(db, project_id, current_user.id)
    report = _build_project_report_payload(db, project)

    output = StringIO()
    writer = csv.writer(output)
    writer.writerow(["Project", "Task ID", "Title", "Status", "Priority", "Assignee", "Deadline", "Estimated Hours"])
    for t in report["tasks"]:
        writer.writerow(
            [
                project.name,
                t["id"],
                t["title"],
                t["status"],
                t["priority"],
                t["assignee"],
                t["deadline"] or "",
                t["estimated_effort_hours"] or "",
            ]
        )

    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{project.name.replace(" ", "_")}_report.csv"'},
    )


@router.get("/project/{project_id}/export/pdf")
def export_project_pdf(
    project_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project, _ = get_authorized_project(db, project_id, current_user.id)
    report = _build_project_report_payload(db, project)
    report["overview"] = project.description or f"Project status report for {project.name}."
    report["next_steps"] = [r["recommendation"] for r in report["risks"]] or ["Continue executing scheduled tasks."]

    pdf_bytes = build_project_report_pdf(report)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{project.name.replace(" ", "_")}_report.pdf"'},
    )


@router.get("/member/{user_id}")
def member_report(
    user_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project_ids = _user_accessible_project_ids(db, current_user.id)
    if user_id != current_user.id:
        shared_team = (
            db.query(TeamMember)
            .filter(
                TeamMember.user_id == user_id,
                TeamMember.team_id.in_(
                    db.query(TeamMember.team_id).filter(TeamMember.user_id == current_user.id)
                ),
            )
            .first()
        )
        if not shared_team:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this member report.")

    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    tasks = (
        db.query(Task)
        .options(joinedload(Task.project))
        .filter(Task.project_id.in_(project_ids), Task.assigned_to == user_id)
        .all()
        if project_ids
        else []
    )
    now = datetime.now(timezone.utc)
    completed = sum(1 for t in tasks if t.status == "Completed")
    overdue = sum(1 for t in tasks if t.deadline and t.status != "Completed" and _ensure_aware(t.deadline) < now)

    return {
        "user": {
            "id": target_user.id,
            "full_name": target_user.full_name,
            "email": target_user.email,
            "skills": target_user.skills,
        },
        "summary": {
            "total_assigned": len(tasks),
            "completed": completed,
            "pending": len(tasks) - completed,
            "overdue": overdue,
            "completion_rate": round((completed / len(tasks)) * 100.0, 1) if tasks else 0.0,
        },
        "tasks": [
            {
                "id": t.id,
                "title": t.title,
                "project_name": t.project.name if t.project else "",
                "status": t.status,
                "priority": t.priority,
                "deadline": t.deadline.isoformat() if t.deadline else None,
            }
            for t in tasks
        ],
    }
