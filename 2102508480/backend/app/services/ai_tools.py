from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_authorized_project
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.team import TeamMember
from app.models.user import User
from app.services.project_service import (
    _ensure_aware,
    compute_project_stats,
    create_task_record,
    update_task_status_record,
)
from app.utils.activity import log_activity
from app.utils.notifications import create_notification


def _resolve_accessible_projects(db: Session, user_id: str) -> List[Project]:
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
    return (
        db.query(Project)
        .filter(
            (Project.team_id.in_(team_ids) if team_ids else False)
            | (Project.id.in_(pm_ids) if pm_ids else False)
        )
        .all()
    )


def _resolve_project(db: Session, user: User, project_id: Optional[str] = None) -> Project:
    if project_id:
        project, _ = get_authorized_project(db, project_id, user.id)
        return project
    projects = _resolve_accessible_projects(db, user.id)
    if not projects:
        raise ValueError("You do not have any accessible projects yet. Create a team and project first.")
    return projects[0]


def tool_get_project_details(db: Session, user: User, project_id: Optional[str] = None) -> Dict[str, Any]:
    project = _resolve_project(db, user, project_id)
    stats = compute_project_stats(db, project.id)
    team_members = (
        db.query(TeamMember)
        .options(joinedload(TeamMember.user))
        .filter(TeamMember.team_id == project.team_id)
        .all()
    )
    return {
        "project_id": project.id,
        "name": project.name,
        "description": project.description,
        "category": project.category,
        "status": project.status,
        "priority": project.priority,
        "start_date": project.start_date.isoformat() if project.start_date else None,
        "deadline": project.deadline.isoformat() if project.deadline else None,
        "stats": stats.model_dump(),
        "team_members": [
            {
                "user_id": tm.user_id,
                "name": tm.user.full_name,
                "role": tm.role,
                "skills": tm.user.skills,
            }
            for tm in team_members
        ],
    }


def tool_get_project_tasks(
    db: Session,
    user: User,
    project_id: Optional[str] = None,
    assignee_name: Optional[str] = None,
    only_mine: bool = False,
) -> Dict[str, Any]:
    project = _resolve_project(db, user, project_id)
    tasks = (
        db.query(Task)
        .options(joinedload(Task.assignee))
        .filter(Task.project_id == project.id)
        .order_by(Task.deadline.asc().nullslast())
        .all()
    )
    if only_mine:
        tasks = [t for t in tasks if t.assigned_to == user.id]
    elif assignee_name:
        needle = assignee_name.strip().lower()
        tasks = [t for t in tasks if t.assignee and needle in t.assignee.full_name.lower()]

    now = datetime.now(timezone.utc)
    return {
        "project_name": project.name,
        "count": len(tasks),
        "tasks": [
            {
                "task_id": t.id,
                "title": t.title,
                "status": t.status,
                "priority": t.priority,
                "assignee": t.assignee.full_name if t.assignee else "Unassigned",
                "deadline": t.deadline.isoformat() if t.deadline else None,
                "is_overdue": bool(t.deadline and t.status != "Completed" and _ensure_aware(t.deadline) < now),
                "estimated_effort_hours": t.estimated_effort_hours,
            }
            for t in tasks
        ],
    }


def tool_get_pending_tasks(
    db: Session,
    user: User,
    project_id: Optional[str] = None,
    only_mine: bool = False,
) -> Dict[str, Any]:
    if project_id:
        project = _resolve_project(db, user, project_id)
        project_ids = [project.id]
    else:
        project_ids = [p.id for p in _resolve_accessible_projects(db, user.id)]

    if not project_ids:
        return {"count": 0, "tasks": []}

    query = (
        db.query(Task)
        .options(joinedload(Task.assignee), joinedload(Task.project))
        .filter(Task.project_id.in_(project_ids), Task.status != "Completed")
    )
    if only_mine:
        query = query.filter(Task.assigned_to == user.id)

    tasks = query.order_by(Task.deadline.asc().nullslast()).all()
    return {
        "count": len(tasks),
        "tasks": [
            {
                "task_id": t.id,
                "title": t.title,
                "project_name": t.project.name if t.project else "",
                "status": t.status,
                "priority": t.priority,
                "assignee": t.assignee.full_name if t.assignee else "Unassigned",
                "deadline": t.deadline.isoformat() if t.deadline else None,
            }
            for t in tasks
        ],
    }


def tool_get_overdue_tasks(
    db: Session,
    user: User,
    project_id: Optional[str] = None,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    if project_id:
        project = _resolve_project(db, user, project_id)
        project_ids = [project.id]
    else:
        project_ids = [p.id for p in _resolve_accessible_projects(db, user.id)]

    if not project_ids:
        return {"count": 0, "overdue_tasks": []}

    tasks = (
        db.query(Task)
        .options(joinedload(Task.assignee), joinedload(Task.project))
        .filter(
            Task.project_id.in_(project_ids),
            Task.status != "Completed",
            Task.deadline.is_not(None),
            Task.deadline < now,
        )
        .order_by(Task.deadline.asc())
        .all()
    )
    return {
        "count": len(tasks),
        "overdue_tasks": [
            {
                "task_id": t.id,
                "title": t.title,
                "project_name": t.project.name if t.project else "",
                "assignee": t.assignee.full_name if t.assignee else "Unassigned",
                "priority": t.priority,
                "deadline": t.deadline.isoformat() if t.deadline else None,
                "days_overdue": max(1, (now.date() - _ensure_aware(t.deadline).date()).days),
            }
            for t in tasks
        ],
    }


def tool_calculate_project_progress(
    db: Session,
    user: User,
    project_id: Optional[str] = None,
) -> Dict[str, Any]:
    project = _resolve_project(db, user, project_id)
    stats = compute_project_stats(db, project.id)
    return {
        "project_id": project.id,
        "project_name": project.name,
        "status": project.status,
        "deadline": project.deadline.isoformat() if project.deadline else None,
        "total_tasks": stats.total_tasks,
        "completed_tasks": stats.completed_tasks,
        "in_progress_tasks": stats.in_progress_tasks,
        "in_review_tasks": stats.in_review_tasks,
        "todo_tasks": stats.todo_tasks,
        "pending_tasks": stats.total_tasks - stats.completed_tasks,
        "overdue_tasks": stats.overdue_tasks,
        "completion_percentage": stats.completion_percentage,
    }


def _find_task_by_title_or_id(db: Session, project_id: str, task_query: str) -> Task:
    task = db.query(Task).filter(Task.project_id == project_id, Task.id == task_query).first()
    if task:
        return task
    tasks = db.query(Task).filter(Task.project_id == project_id).all()
    needle = task_query.strip().lower()
    exact = [t for t in tasks if t.title.lower() == needle]
    if exact:
        return exact[0]
    partial = [t for t in tasks if needle in t.title.lower()]
    if partial:
        return partial[0]
    raise ValueError(f'No task matching "{task_query}" was found in this project.')


def _find_team_member_by_name(db: Session, team_id: str, member_query: str) -> TeamMember:
    members = (
        db.query(TeamMember)
        .options(joinedload(TeamMember.user))
        .filter(TeamMember.team_id == team_id)
        .all()
    )
    needle = member_query.strip().lower()
    for tm in members:
        if tm.user.id == member_query or tm.user.full_name.lower() == needle or needle in tm.user.full_name.lower():
            return tm
    raise ValueError(f'No team member matching "{member_query}" was found in this project\'s team.')


def tool_create_task(
    db: Session,
    user: User,
    title: str,
    project_id: Optional[str] = None,
    description: Optional[str] = None,
    priority: str = "Medium",
    assignee_name: Optional[str] = None,
    deadline_iso: Optional[str] = None,
) -> Dict[str, Any]:
    project = _resolve_project(db, user, project_id)
    team_membership = (
        db.query(TeamMember)
        .filter(TeamMember.team_id == project.team_id, TeamMember.user_id == user.id)
        .first()
    )
    is_leader = bool(team_membership and team_membership.role == "Team Leader")

    assigned_to = None
    if assignee_name:
        target_member = _find_team_member_by_name(db, project.team_id, assignee_name)
        if target_member.user_id != user.id and not is_leader:
            raise PermissionError("Only a Team Leader can assign tasks to other members.")
        assigned_to = target_member.user_id

    deadline_dt = None
    if deadline_iso:
        deadline_dt = datetime.fromisoformat(deadline_iso.replace("Z", "+00:00"))
        if deadline_dt.tzinfo is None:
            deadline_dt = deadline_dt.replace(tzinfo=timezone.utc)

    task = create_task_record(
        db,
        project=project,
        creator_id=user.id,
        title=title.strip(),
        description=description,
        assigned_to=assigned_to,
        priority=priority if priority in ("Low", "Medium", "High", "Critical") else "Medium",
        deadline=deadline_dt,
    )
    db.commit()
    return {
        "success": True,
        "task_id": task.id,
        "title": task.title,
        "project_name": project.name,
        "priority": task.priority,
        "status": task.status,
    }


def tool_update_task_status(
    db: Session,
    user: User,
    task_title_or_id: str,
    new_status: str,
    project_id: Optional[str] = None,
) -> Dict[str, Any]:
    if new_status not in ("To Do", "In Progress", "In Review", "Completed"):
        raise ValueError("Status must be one of: To Do, In Progress, In Review, Completed.")

    project = _resolve_project(db, user, project_id)
    task = _find_task_by_title_or_id(db, project.id, task_title_or_id)

    team_membership = (
        db.query(TeamMember)
        .filter(TeamMember.team_id == project.team_id, TeamMember.user_id == user.id)
        .first()
    )
    is_leader = bool(team_membership and team_membership.role == "Team Leader")
    if not is_leader and task.assigned_to not in (None, user.id) and task.created_by != user.id:
        raise PermissionError("You are only permitted to update tasks assigned to you.")

    update_task_status_record(db, task=task, new_status=new_status, actor_id=user.id)
    db.commit()
    return {
        "success": True,
        "task_id": task.id,
        "title": task.title,
        "new_status": task.status,
    }


def tool_assign_task(
    db: Session,
    user: User,
    task_title_or_id: str,
    member_name_or_id: str,
    project_id: Optional[str] = None,
) -> Dict[str, Any]:
    project = _resolve_project(db, user, project_id)
    team_membership = (
        db.query(TeamMember)
        .filter(TeamMember.team_id == project.team_id, TeamMember.user_id == user.id)
        .first()
    )
    if not team_membership or team_membership.role != "Team Leader":
        raise PermissionError("Only a Team Leader can assign tasks to team members.")

    task = _find_task_by_title_or_id(db, project.id, task_title_or_id)
    member = _find_team_member_by_name(db, project.team_id, member_name_or_id)
    task.assigned_to = member.user_id

    if member.user_id != user.id:
        create_notification(
            db,
            user_id=member.user_id,
            notif_type="task_assigned",
            title="Task Assigned via AI Assistant",
            message=f'"{task.title}" in "{project.name}" was assigned to you.',
            link=f"/projects/{project.id}",
        )
    log_activity(
        db,
        actor_id=user.id,
        action="task_assigned",
        entity_type="task",
        entity_id=task.id,
        project_id=project.id,
        team_id=project.team_id,
        description=f'Assigned "{task.title}" to {member.user.full_name}',
    )
    db.commit()
    return {
        "success": True,
        "task_id": task.id,
        "title": task.title,
        "assigned_to": member.user.full_name,
    }


def tool_update_task_deadline(
    db: Session,
    user: User,
    task_title_or_id: str,
    deadline_iso: str,
    project_id: Optional[str] = None,
) -> Dict[str, Any]:
    project = _resolve_project(db, user, project_id)
    team_membership = (
        db.query(TeamMember)
        .filter(TeamMember.team_id == project.team_id, TeamMember.user_id == user.id)
        .first()
    )
    if not team_membership or team_membership.role != "Team Leader":
        raise PermissionError("Only a Team Leader can change task deadlines.")

    task = _find_task_by_title_or_id(db, project.id, task_title_or_id)
    dt = datetime.fromisoformat(deadline_iso.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    task.deadline = dt
    log_activity(
        db,
        actor_id=user.id,
        action="deadline_updated",
        entity_type="task",
        entity_id=task.id,
        project_id=project.id,
        team_id=project.team_id,
        description=f'Updated deadline of "{task.title}" to {dt.date().isoformat()}',
    )
    db.commit()
    return {
        "success": True,
        "task_id": task.id,
        "title": task.title,
        "deadline": dt.isoformat(),
    }
