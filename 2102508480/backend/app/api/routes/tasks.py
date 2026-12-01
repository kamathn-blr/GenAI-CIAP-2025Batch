from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_authorized_project, get_current_user
from app.database.session import get_db
from app.models.project import Project, ProjectMember
from app.models.task import Task, TaskComment, TaskDependency
from app.models.team import TeamMember
from app.models.user import User
from app.schemas.task import (
    TaskCommentCreate,
    TaskCommentOut,
    TaskCreate,
    TaskOut,
    TaskStatusUpdate,
    TaskUpdate,
)
from app.services.project_service import (
    create_task_record,
    serialize_task,
    update_task_status_record,
)
from app.utils.activity import log_activity
from app.utils.notifications import create_notification

router = APIRouter(prefix="/tasks", tags=["Tasks"])


def _load_task_with_relations(db: Session, task_id: str) -> Task:
    task = (
        db.query(Task)
        .options(
            joinedload(Task.project),
            joinedload(Task.assignee),
            joinedload(Task.comments),
            joinedload(Task.dependencies),
        )
        .filter(Task.id == task_id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    return task


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project, team_membership = get_authorized_project(db, payload.project_id, current_user.id)
    is_leader = bool(team_membership and team_membership.role == "Team Leader")

    if payload.assigned_to and payload.assigned_to != current_user.id and not is_leader:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a Team Leader can assign tasks to other members.",
        )

    try:
        task = create_task_record(
            db,
            project=project,
            creator_id=current_user.id,
            title=payload.title.strip(),
            description=payload.description.strip() if payload.description else None,
            assigned_to=payload.assigned_to,
            priority=payload.priority,
            status=payload.status,
            start_date=payload.start_date,
            deadline=payload.deadline,
            estimated_effort_hours=payload.estimated_effort_hours,
            actual_effort_hours=payload.actual_effort_hours,
            dependency_ids=payload.dependency_ids,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    db.commit()
    loaded = _load_task_with_relations(db, task.id)
    return serialize_task(loaded)


@router.get("", response_model=List[TaskOut])
def list_tasks(
    project_id: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    priority: Optional[str] = Query(None),
    assigned_to: Optional[str] = Query(None),
    overdue_only: bool = Query(False),
    search: Optional[str] = Query(None),
    sort_by: str = Query("created_at", pattern="^(created_at|deadline|priority|status|title)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=250),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if project_id:
        get_authorized_project(db, project_id, current_user.id)
        project_ids = [project_id]
    else:
        team_ids = [
            tm.team_id
            for tm in db.query(TeamMember).filter(TeamMember.user_id == current_user.id).all()
        ]
        pm_ids = [
            pm.project_id
            for pm in db.query(ProjectMember).filter(ProjectMember.user_id == current_user.id).all()
        ]
        accessible = (
            db.query(Project.id)
            .filter(
                (Project.team_id.in_(team_ids) if team_ids else False)
                | (Project.id.in_(pm_ids) if pm_ids else False)
            )
            .all()
        )
        project_ids = [row[0] for row in accessible]

    if not project_ids:
        return []

    query = (
        db.query(Task)
        .options(
            joinedload(Task.project),
            joinedload(Task.assignee),
            joinedload(Task.comments),
            joinedload(Task.dependencies),
        )
        .filter(Task.project_id.in_(project_ids))
    )

    if status_filter:
        query = query.filter(Task.status == status_filter)
    if priority:
        query = query.filter(Task.priority == priority)
    if assigned_to == "me":
        query = query.filter(Task.assigned_to == current_user.id)
    elif assigned_to == "unassigned":
        query = query.filter(Task.assigned_to.is_(None))
    elif assigned_to:
        query = query.filter(Task.assigned_to == assigned_to)
    if overdue_only:
        now = datetime.now(timezone.utc)
        query = query.filter(Task.deadline.is_not(None), Task.deadline < now, Task.status != "Completed")
    if search:
        like = f"%{search.strip()}%"
        query = query.filter(Task.title.ilike(like) | Task.description.ilike(like))

    sort_col = getattr(Task, sort_by, Task.created_at)
    query = query.order_by(sort_col.asc() if sort_order == "asc" else sort_col.desc())

    offset = (page - 1) * page_size
    tasks = query.offset(offset).limit(page_size).all()
    return [serialize_task(t) for t in tasks]


@router.get("/{task_id}", response_model=TaskOut)
def get_task(
    task_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = _load_task_with_relations(db, task_id)
    get_authorized_project(db, task.project_id, current_user.id)
    return serialize_task(task)


@router.put("/{task_id}", response_model=TaskOut)
def update_task(
    task_id: str,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = _load_task_with_relations(db, task_id)
    project, team_membership = get_authorized_project(db, task.project_id, current_user.id)
    is_leader = bool(team_membership and team_membership.role == "Team Leader")

    update_data = payload.model_dump(exclude_unset=True)

    if not is_leader:
        if task.assigned_to != current_user.id and task.created_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Team Members can only edit tasks assigned to or created by them.",
            )
        if "assigned_to" in update_data and update_data["assigned_to"] != task.assigned_to:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only a Team Leader can reassign tasks.",
            )
        if "deadline" in update_data and update_data["deadline"] != task.deadline:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only a Team Leader can modify task deadlines.",
            )

    if "assigned_to" in update_data and update_data["assigned_to"]:
        member_exists = (
            db.query(TeamMember)
            .filter(TeamMember.team_id == project.team_id, TeamMember.user_id == update_data["assigned_to"])
            .first()
        )
        if not member_exists:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Assignee must belong to project team.")

    old_assignee = task.assigned_to
    if "status" in update_data and update_data["status"] is not None:
        update_task_status_record(db, task=task, new_status=update_data.pop("status"), actor_id=current_user.id)

    if "dependency_ids" in update_data:
        dep_ids = update_data.pop("dependency_ids") or []
        db.query(TaskDependency).filter(TaskDependency.task_id == task.id).delete()
        for dep_id in set(dep_ids):
            if dep_id != task.id:
                dep_exists = db.query(Task).filter(Task.id == dep_id, Task.project_id == project.id).first()
                if dep_exists:
                    db.add(TaskDependency(task_id=task.id, depends_on_task_id=dep_id))

    for field, value in update_data.items():
        if field == "title" and isinstance(value, str):
            value = value.strip()
        setattr(task, field, value)

    if task.assigned_to and task.assigned_to != old_assignee and task.assigned_to != current_user.id:
        create_notification(
            db,
            user_id=task.assigned_to,
            notif_type="task_assigned",
            title="Task Assigned to You",
            message=f'You were assigned "{task.title}" in project "{project.name}".',
            link=f"/projects/{project.id}",
            send_email=True,
        )

    log_activity(
        db,
        actor_id=current_user.id,
        action="task_updated",
        entity_type="task",
        entity_id=task.id,
        project_id=project.id,
        team_id=project.team_id,
        description=f'Updated task "{task.title}"',
    )
    db.commit()
    return serialize_task(_load_task_with_relations(db, task.id))


@router.patch("/{task_id}/status", response_model=TaskOut)
def update_task_status(
    task_id: str,
    payload: TaskStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = _load_task_with_relations(db, task_id)
    _, team_membership = get_authorized_project(db, task.project_id, current_user.id)
    is_leader = bool(team_membership and team_membership.role == "Team Leader")

    if not is_leader and task.assigned_to not in (None, current_user.id) and task.created_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only update status for your assigned tasks.",
        )

    update_task_status_record(db, task=task, new_status=payload.status, actor_id=current_user.id)
    db.commit()
    return serialize_task(_load_task_with_relations(db, task.id))


@router.delete("/{task_id}", status_code=status.HTTP_200_OK)
def delete_task(
    task_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = _load_task_with_relations(db, task_id)
    _, team_membership = get_authorized_project(db, task.project_id, current_user.id)
    is_leader = bool(team_membership and team_membership.role == "Team Leader")
    if not is_leader and task.created_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a Team Leader or the task creator can delete this task.",
        )

    db.delete(task)
    db.commit()
    return {"message": "Task deleted successfully."}


@router.get("/{task_id}/comments", response_model=List[TaskCommentOut])
def list_comments(
    task_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = _load_task_with_relations(db, task_id)
    get_authorized_project(db, task.project_id, current_user.id)
    comments = (
        db.query(TaskComment)
        .options(joinedload(TaskComment.author))
        .filter(TaskComment.task_id == task_id)
        .order_by(TaskComment.created_at.asc())
        .all()
    )
    return comments


@router.post("/{task_id}/comments", response_model=TaskCommentOut, status_code=status.HTTP_201_CREATED)
def add_comment(
    task_id: str,
    payload: TaskCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = _load_task_with_relations(db, task_id)
    project, _ = get_authorized_project(db, task.project_id, current_user.id)

    comment = TaskComment(
        task_id=task.id,
        user_id=current_user.id,
        content=payload.content.strip(),
    )
    db.add(comment)

    notified_users = set()
    for target_uid in (task.assigned_to, task.created_by):
        if target_uid and target_uid != current_user.id and target_uid not in notified_users:
            notified_users.add(target_uid)
            create_notification(
                db,
                user_id=target_uid,
                notif_type="new_comment",
                title=f"New comment on {task.title}",
                message=f'{current_user.full_name}: "{comment.content[:120]}"',
                link=f"/projects/{project.id}",
            )

    log_activity(
        db,
        actor_id=current_user.id,
        action="comment_added",
        entity_type="task",
        entity_id=task.id,
        project_id=project.id,
        team_id=project.team_id,
        description=f'Commented on "{task.title}"',
    )
    db.commit()
    comment = (
        db.query(TaskComment)
        .options(joinedload(TaskComment.author))
        .filter(TaskComment.id == comment.id)
        .first()
    )
    return comment
