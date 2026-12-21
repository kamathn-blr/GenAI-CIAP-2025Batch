from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.collaboration import ActivityLog, Notification
from app.models.project import Project, ProjectMember
from app.models.team import TeamMember
from app.models.user import User
from app.schemas.collaboration import ActivityLogOut, NotificationOut

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=List[NotificationOut])
def list_notifications(
    unread_only: bool = Query(False),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Notification).filter(Notification.user_id == current_user.id)
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))
    return query.order_by(Notification.created_at.desc()).limit(limit).all()


@router.get("/unread-count")
def unread_count(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .count()
    )
    return {"unread_count": count}


@router.patch("/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notif = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return notif


@router.patch("/read-all", status_code=status.HTTP_200_OK)
def mark_all_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read.is_(False),
    ).update({"is_read": True})
    db.commit()
    return {"message": "All notifications marked as read."}


@router.get("/activity", response_model=List[ActivityLogOut])
def list_recent_activity(
    project_id: str | None = Query(None),
    limit: int = Query(25, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    team_ids = [
        tm.team_id
        for tm in db.query(TeamMember).filter(TeamMember.user_id == current_user.id).all()
    ]
    pm_project_ids = [
        pm.project_id
        for pm in db.query(ProjectMember).filter(ProjectMember.user_id == current_user.id).all()
    ]
    accessible_projects = [
        p.id
        for p in db.query(Project.id)
        .filter(
            (Project.team_id.in_(team_ids) if team_ids else False)
            | (Project.id.in_(pm_project_ids) if pm_project_ids else False)
        )
        .all()
    ]

    query = db.query(ActivityLog).options(joinedload(ActivityLog.actor))
    if project_id:
        if project_id not in accessible_projects:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")
        query = query.filter(ActivityLog.project_id == project_id)
    else:
        query = query.filter(
            (ActivityLog.project_id.in_(accessible_projects) if accessible_projects else False)
            | (ActivityLog.team_id.in_(team_ids) if team_ids else False)
            | (ActivityLog.actor_id == current_user.id)
        )

    rows = query.order_by(ActivityLog.created_at.desc()).limit(limit).all()
    return [
        ActivityLogOut(
            id=row.id,
            project_id=row.project_id,
            team_id=row.team_id,
            actor_id=row.actor_id,
            actor_name=row.actor.full_name if row.actor else "System",
            action=row.action,
            entity_type=row.entity_type,
            entity_id=row.entity_id,
            description=row.description,
            created_at=row.created_at,
        )
        for row in rows
    ]
