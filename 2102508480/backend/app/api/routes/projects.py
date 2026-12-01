from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import (
    get_authorized_project,
    get_current_user,
    require_project_leader,
    require_team_leader,
)
from app.database.session import get_db
from app.models.project import Milestone, Project, ProjectMember
from app.models.team import Team, TeamMember
from app.models.user import User
from app.schemas.project import (
    MilestoneCreate,
    MilestoneOut,
    MilestoneUpdate,
    ProjectCreate,
    ProjectMemberAdd,
    ProjectMemberOut,
    ProjectOut,
    ProjectUpdate,
)
from app.services.project_service import compute_project_stats
from app.utils.activity import log_activity

router = APIRouter(prefix="/projects", tags=["Projects"])


def _serialize_project(db: Session, project: Project, current_user_id: str) -> ProjectOut:
    members = (
        db.query(ProjectMember)
        .options(joinedload(ProjectMember.user))
        .filter(ProjectMember.project_id == project.id)
        .all()
    )
    milestones = (
        db.query(Milestone)
        .filter(Milestone.project_id == project.id)
        .order_by(Milestone.due_date.asc().nullslast())
        .all()
    )
    team = db.query(Team).filter(Team.id == project.team_id).first()
    team_member = (
        db.query(TeamMember)
        .filter(TeamMember.team_id == project.team_id, TeamMember.user_id == current_user_id)
        .first()
    )
    stats = compute_project_stats(db, project.id)

    return ProjectOut(
        id=project.id,
        name=project.name,
        description=project.description,
        category=project.category,
        start_date=project.start_date,
        deadline=project.deadline,
        status=project.status,
        priority=project.priority,
        team_id=project.team_id,
        team_name=team.name if team else None,
        created_by=project.created_by,
        created_at=project.created_at,
        updated_at=project.updated_at,
        my_team_role=team_member.role if team_member else "Team Member",
        stats=stats,
        members=[ProjectMemberOut.model_validate(m) for m in members],
        milestones=[MilestoneOut.model_validate(ms) for ms in milestones],
    )


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_team_leader(db, payload.team_id, current_user.id)

    project = Project(
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        category=payload.category.strip(),
        start_date=payload.start_date,
        deadline=payload.deadline,
        team_id=payload.team_id,
        priority=payload.priority,
        status=payload.status,
        created_by=current_user.id,
    )
    db.add(project)
    db.flush()

    team_members = db.query(TeamMember).filter(TeamMember.team_id == payload.team_id).all()
    allowed_ids = {tm.user_id for tm in team_members}
    selected_ids = set(payload.member_ids) if payload.member_ids else allowed_ids
    selected_ids.add(current_user.id)

    for uid in selected_ids:
        if uid in allowed_ids:
            tm = next((m for m in team_members if m.user_id == uid), None)
            db.add(
                ProjectMember(
                    project_id=project.id,
                    user_id=uid,
                    role=tm.role if tm else "Team Member",
                )
            )

    log_activity(
        db,
        actor_id=current_user.id,
        action="project_created",
        entity_type="project",
        entity_id=project.id,
        project_id=project.id,
        team_id=project.team_id,
        description=f'Created project "{project.name}"',
    )
    db.commit()
    db.refresh(project)
    return _serialize_project(db, project, current_user.id)


@router.get("", response_model=List[ProjectOut])
def list_projects(
    status_filter: str | None = Query(None, alias="status"),
    priority: str | None = Query(None),
    team_id: str | None = Query(None),
    search: str | None = Query(None),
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

    if not team_ids and not pm_project_ids:
        return []

    query = db.query(Project).filter(
        (Project.team_id.in_(team_ids) if team_ids else False)
        | (Project.id.in_(pm_project_ids) if pm_project_ids else False)
    )
    if status_filter:
        query = query.filter(Project.status == status_filter)
    if priority:
        query = query.filter(Project.priority == priority)
    if team_id:
        query = query.filter(Project.team_id == team_id)
    if search:
        like = f"%{search.strip()}%"
        query = query.filter(Project.name.ilike(like) | Project.description.ilike(like))

    projects = query.order_by(Project.created_at.desc()).all()
    return [_serialize_project(db, p, current_user.id) for p in projects]


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(
    project_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project, _ = get_authorized_project(db, project_id, current_user.id)
    return _serialize_project(db, project, current_user.id)


@router.put("/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: str,
    payload: ProjectUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = require_project_leader(db, project_id, current_user.id)
    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if field in ("name", "category") and isinstance(value, str):
            value = value.strip()
        setattr(project, field, value)

    log_activity(
        db,
        actor_id=current_user.id,
        action="project_updated",
        entity_type="project",
        entity_id=project.id,
        project_id=project.id,
        team_id=project.team_id,
        description=f'Updated project "{project.name}"',
    )
    db.commit()
    db.refresh(project)
    return _serialize_project(db, project, current_user.id)


@router.delete("/{project_id}", status_code=status.HTTP_200_OK)
def delete_project(
    project_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = require_project_leader(db, project_id, current_user.id)
    db.delete(project)
    db.commit()
    return {"message": "Project deleted successfully."}


@router.post("/{project_id}/members", response_model=ProjectMemberOut, status_code=status.HTTP_201_CREATED)
def add_project_member(
    project_id: str,
    payload: ProjectMemberAdd,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = require_project_leader(db, project_id, current_user.id)
    tm = (
        db.query(TeamMember)
        .filter(TeamMember.team_id == project.team_id, TeamMember.user_id == payload.user_id)
        .first()
    )
    if not tm:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User must belong to the project's team before being added.",
        )

    existing = (
        db.query(ProjectMember)
        .filter(ProjectMember.project_id == project_id, ProjectMember.user_id == payload.user_id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="User is already in this project.")

    pm = ProjectMember(project_id=project_id, user_id=payload.user_id, role=payload.role)
    db.add(pm)
    db.commit()
    db.refresh(pm)
    pm = (
        db.query(ProjectMember)
        .options(joinedload(ProjectMember.user))
        .filter(ProjectMember.id == pm.id)
        .first()
    )
    return pm


@router.delete("/{project_id}/members/{user_id}", status_code=status.HTTP_200_OK)
def remove_project_member(
    project_id: str,
    user_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_project_leader(db, project_id, current_user.id)
    pm = (
        db.query(ProjectMember)
        .filter(ProjectMember.project_id == project_id, ProjectMember.user_id == user_id)
        .first()
    )
    if not pm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project member not found.")
    db.delete(pm)
    db.commit()
    return {"message": "Member removed from project."}


@router.post("/{project_id}/milestones", response_model=MilestoneOut, status_code=status.HTTP_201_CREATED)
def create_milestone(
    project_id: str,
    payload: MilestoneCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = require_project_leader(db, project_id, current_user.id)
    ms = Milestone(
        project_id=project.id,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        due_date=payload.due_date,
    )
    db.add(ms)
    db.commit()
    db.refresh(ms)
    return ms


@router.patch("/{project_id}/milestones/{milestone_id}", response_model=MilestoneOut)
def update_milestone(
    project_id: str,
    milestone_id: str,
    payload: MilestoneUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_project_leader(db, project_id, current_user.id)
    ms = (
        db.query(Milestone)
        .filter(Milestone.id == milestone_id, Milestone.project_id == project_id)
        .first()
    )
    if not ms:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Milestone not found.")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(ms, field, value)
    db.commit()
    db.refresh(ms)
    return ms


@router.delete("/{project_id}/milestones/{milestone_id}", status_code=status.HTTP_200_OK)
def delete_milestone(
    project_id: str,
    milestone_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_project_leader(db, project_id, current_user.id)
    ms = (
        db.query(Milestone)
        .filter(Milestone.id == milestone_id, Milestone.project_id == project_id)
        .first()
    )
    if not ms:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Milestone not found.")
    db.delete(ms)
    db.commit()
    return {"message": "Milestone deleted."}
