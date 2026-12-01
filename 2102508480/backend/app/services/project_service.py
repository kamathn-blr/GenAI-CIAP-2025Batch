from datetime import datetime, timezone
from typing import Dict, List, Optional
from sqlalchemy.orm import Session, joinedload

from app.models.project import Project, ProjectMember
from app.models.task import Task, TaskComment, TaskDependency
from app.models.team import TeamMember
from app.schemas.project import ProjectStats
from app.utils.activity import log_activity
from app.utils.notifications import create_notification


def compute_project_stats(db: Session, project_id: str) -> ProjectStats:
    tasks = db.query(Task).filter(Task.project_id == project_id).all()
    now = datetime.now(timezone.utc)

    total = len(tasks)
    completed = sum(1 for t in tasks if t.status == "Completed")
    in_progress = sum(1 for t in tasks if t.status == "In Progress")
    in_review = sum(1 for t in tasks if t.status == "In Review")
    todo = sum(1 for t in tasks if t.status == "To Do")
    overdue = sum(
        1
        for t in tasks
        if t.deadline
        and t.status != "Completed"
        and _ensure_aware(t.deadline) < now
    )
    pct = round((completed / total) * 100.0, 1) if total > 0 else 0.0

    return ProjectStats(
        total_tasks=total,
        completed_tasks=completed,
        in_progress_tasks=in_progress,
        in_review_tasks=in_review,
        todo_tasks=todo,
        overdue_tasks=overdue,
        completion_percentage=pct,
    )


def _ensure_aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def serialize_task(task: Task) -> dict:
    now = datetime.now(timezone.utc)
    is_overdue = bool(
        task.deadline
        and task.status != "Completed"
        and _ensure_aware(task.deadline) < now
    )
    return {
        "id": task.id,
        "project_id": task.project_id,
        "project_name": task.project.name if task.project else None,
        "title": task.title,
        "description": task.description,
        "assigned_to": task.assigned_to,
        "assignee": task.assignee,
        "created_by": task.created_by,
        "priority": task.priority,
        "status": task.status,
        "start_date": task.start_date,
        "deadline": task.deadline,
        "estimated_effort_hours": task.estimated_effort_hours,
        "actual_effort_hours": task.actual_effort_hours,
        "completed_at": task.completed_at,
        "created_at": task.created_at,
        "updated_at": task.updated_at,
        "comment_count": len(task.comments) if task.comments is not None else 0,
        "dependency_ids": [d.depends_on_task_id for d in (task.dependencies or [])],
        "is_overdue": is_overdue,
    }


def create_task_record(
    db: Session,
    *,
    project: Project,
    creator_id: str,
    title: str,
    description: Optional[str] = None,
    assigned_to: Optional[str] = None,
    priority: str = "Medium",
    status: str = "To Do",
    start_date: Optional[datetime] = None,
    deadline: Optional[datetime] = None,
    estimated_effort_hours: Optional[float] = None,
    actual_effort_hours: Optional[float] = None,
    dependency_ids: Optional[List[str]] = None,
) -> Task:
    if assigned_to:
        is_team_member = (
            db.query(TeamMember)
            .filter(TeamMember.team_id == project.team_id, TeamMember.user_id == assigned_to)
            .first()
        )
        if not is_team_member:
            raise ValueError("Assignee must be a member of the project's team.")

    completed_at = datetime.now(timezone.utc) if status == "Completed" else None
    task = Task(
        project_id=project.id,
        title=title,
        description=description,
        assigned_to=assigned_to,
        created_by=creator_id,
        priority=priority,
        status=status,
        start_date=start_date,
        deadline=deadline,
        estimated_effort_hours=estimated_effort_hours,
        actual_effort_hours=actual_effort_hours,
        completed_at=completed_at,
    )
    db.add(task)
    db.flush()

    if dependency_ids:
        for dep_id in set(dependency_ids):
            if dep_id != task.id:
                dep_exists = (
                    db.query(Task)
                    .filter(Task.id == dep_id, Task.project_id == project.id)
                    .first()
                )
                if dep_exists:
                    db.add(TaskDependency(task_id=task.id, depends_on_task_id=dep_id))

    if assigned_to and assigned_to != creator_id:
        create_notification(
            db,
            user_id=assigned_to,
            notif_type="task_assigned",
            title="New Task Assigned",
            message=f'You have been assigned "{task.title}" in project "{project.name}".',
            link=f"/projects/{project.id}",
            send_email=True,
        )

    log_activity(
        db,
        actor_id=creator_id,
        action="task_created",
        entity_type="task",
        entity_id=task.id,
        project_id=project.id,
        team_id=project.team_id,
        description=f'Created task "{task.title}"',
    )
    return task


def update_task_status_record(
    db: Session,
    *,
    task: Task,
    new_status: str,
    actor_id: str,
) -> Task:
    old_status = task.status
    task.status = new_status
    if new_status == "Completed":
        task.completed_at = datetime.now(timezone.utc)
    else:
        task.completed_at = None

    if old_status != new_status:
        log_activity(
            db,
            actor_id=actor_id,
            action="task_status_updated",
            entity_type="task",
            entity_id=task.id,
            project_id=task.project_id,
            team_id=task.project.team_id if task.project else None,
            description=f'Moved "{task.title}" from {old_status} to {new_status}',
        )
        if new_status == "Completed" and task.created_by != actor_id:
            create_notification(
                db,
                user_id=task.created_by,
                notif_type="task_completed",
                title="Task Completed",
                message=f'Task "{task.title}" was marked as Completed.',
                link=f"/projects/{task.project_id}",
            )
    return task
