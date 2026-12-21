from datetime import datetime, timedelta, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, get_team_membership, require_team_leader
from app.core.config import get_settings
from app.core.security import generate_secure_token
from app.database.session import get_db
from app.models.project import Project
from app.models.task import Task
from app.models.team import Invitation, Team, TeamMember
from app.models.user import User
from app.schemas.team import (
    InvitationOut,
    JoinTeamRequest,
    TeamCreate,
    TeamInviteRequest,
    TeamMemberOut,
    TeamMemberRoleUpdate,
    TeamOut,
    TeamUpdate,
)
from app.utils.activity import log_activity
from app.utils.notifications import create_notification, send_optional_email

router = APIRouter(prefix="/teams", tags=["Teams"])


def _serialize_team(db: Session, team: Team, current_user_id: str) -> TeamOut:
    members_rows = (
        db.query(TeamMember)
        .options(joinedload(TeamMember.user))
        .filter(TeamMember.team_id == team.id)
        .all()
    )
    project_ids = [p.id for p in db.query(Project).filter(Project.team_id == team.id).all()]

    serialized_members: List[TeamMemberOut] = []
    my_role = None
    for m in members_rows:
        if m.user_id == current_user_id:
            my_role = m.role
        active_cnt = 0
        completed_cnt = 0
        if project_ids:
            active_cnt = (
                db.query(Task)
                .filter(
                    Task.project_id.in_(project_ids),
                    Task.assigned_to == m.user_id,
                    Task.status != "Completed",
                )
                .count()
            )
            completed_cnt = (
                db.query(Task)
                .filter(
                    Task.project_id.in_(project_ids),
                    Task.assigned_to == m.user_id,
                    Task.status == "Completed",
                )
                .count()
            )
        serialized_members.append(
            TeamMemberOut(
                id=m.id,
                team_id=m.team_id,
                user_id=m.user_id,
                role=m.role,
                joined_at=m.joined_at,
                user=m.user,
                active_task_count=active_cnt,
                completed_task_count=completed_cnt,
            )
        )

    return TeamOut(
        id=team.id,
        name=team.name,
        description=team.description,
        created_by=team.created_by,
        created_at=team.created_at,
        updated_at=team.updated_at,
        member_count=len(serialized_members),
        project_count=len(project_ids),
        my_role=my_role,
        members=serialized_members,
    )


@router.post("", response_model=TeamOut, status_code=status.HTTP_201_CREATED)
def create_team(
    payload: TeamCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    team = Team(
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        created_by=current_user.id,
    )
    db.add(team)
    db.flush()

    membership = TeamMember(
        team_id=team.id,
        user_id=current_user.id,
        role="Team Leader",
    )
    db.add(membership)
    log_activity(
        db,
        actor_id=current_user.id,
        action="team_created",
        entity_type="team",
        entity_id=team.id,
        team_id=team.id,
        description=f'Created team "{team.name}"',
    )
    db.commit()
    db.refresh(team)
    return _serialize_team(db, team, current_user.id)


@router.get("", response_model=List[TeamOut])
def list_teams(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    memberships = db.query(TeamMember).filter(TeamMember.user_id == current_user.id).all()
    team_ids = [m.team_id for m in memberships]
    if not team_ids:
        return []
    teams = db.query(Team).filter(Team.id.in_(team_ids)).order_by(Team.created_at.desc()).all()
    return [_serialize_team(db, t, current_user.id) for t in teams]


@router.get("/{team_id}", response_model=TeamOut)
def get_team(
    team_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_team_membership(db, team_id, current_user.id)
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found.")
    return _serialize_team(db, team, current_user.id)


@router.put("/{team_id}", response_model=TeamOut)
def update_team(
    team_id: str,
    payload: TeamUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_team_leader(db, team_id, current_user.id)
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found.")

    if payload.name is not None:
        team.name = payload.name.strip()
    if payload.description is not None:
        team.description = payload.description.strip() or None

    log_activity(
        db,
        actor_id=current_user.id,
        action="team_updated",
        entity_type="team",
        entity_id=team.id,
        team_id=team.id,
        description=f'Updated team "{team.name}"',
    )
    db.commit()
    db.refresh(team)
    return _serialize_team(db, team, current_user.id)


@router.delete("/{team_id}", status_code=status.HTTP_200_OK)
def delete_team(
    team_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_team_leader(db, team_id, current_user.id)
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found.")
    db.delete(team)
    db.commit()
    return {"message": "Team deleted successfully."}


@router.post("/{team_id}/invite", response_model=InvitationOut, status_code=status.HTTP_201_CREATED)
def invite_member(
    team_id: str,
    payload: TeamInviteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_team_leader(db, team_id, current_user.id)
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found.")

    invited_email = payload.email.strip().lower()
    existing_user = db.query(User).filter(User.email == invited_email).first()
    if existing_user:
        already_member = (
            db.query(TeamMember)
            .filter(TeamMember.team_id == team_id, TeamMember.user_id == existing_user.id)
            .first()
        )
        if already_member:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="User is already a member of this team.")

    token = generate_secure_token(32)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=payload.expires_in_hours)

    invitation = Invitation(
        team_id=team_id,
        invited_email=invited_email,
        role=payload.role,
        token=token,
        status="Pending",
        invited_by=current_user.id,
        expires_at=expires_at,
    )
    db.add(invitation)

    settings = get_settings()
    invite_url = f"{settings.FRONTEND_URL}/join-team?token={token}"
    email_sent = False
    if settings.email_configured:
        email_sent = send_optional_email(
            invited_email,
            f"Invitation to join {team.name} on TeamMate AI",
            f"{current_user.full_name} invited you to join {team.name} as {payload.role}.\nAccept here: {invite_url}",
        )

    if existing_user:
        create_notification(
            db,
            user_id=existing_user.id,
            notif_type="team_invitation",
            title=f"Team Invitation: {team.name}",
            message=f"{current_user.full_name} invited you to join {team.name} as {payload.role}. Token: {token}",
            link=f"/join-team?token={token}",
        )

    log_activity(
        db,
        actor_id=current_user.id,
        action="member_invited",
        entity_type="invitation",
        entity_id=invitation.id,
        team_id=team_id,
        description=f"Invited {invited_email} to {team.name} as {payload.role}",
    )
    db.commit()
    db.refresh(invitation)

    out = InvitationOut.model_validate(invitation)
    out.invite_url = invite_url
    out.email_sent = email_sent
    return out


@router.get("/{team_id}/invitations", response_model=List[InvitationOut])
def list_invitations(
    team_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_team_leader(db, team_id, current_user.id)
    settings = get_settings()
    invites = (
        db.query(Invitation)
        .filter(Invitation.team_id == team_id)
        .order_by(Invitation.created_at.desc())
        .all()
    )
    results: List[InvitationOut] = []
    for inv in invites:
        out = InvitationOut.model_validate(inv)
        out.invite_url = f"{settings.FRONTEND_URL}/join-team?token={inv.token}"
        results.append(out)
    return results


@router.delete("/{team_id}/invitations/{invitation_id}", status_code=status.HTTP_200_OK)
def revoke_invitation(
    team_id: str,
    invitation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_team_leader(db, team_id, current_user.id)
    inv = (
        db.query(Invitation)
        .filter(Invitation.id == invitation_id, Invitation.team_id == team_id)
        .first()
    )
    if not inv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found.")
    inv.status = "Revoked"
    db.commit()
    return {"message": "Invitation revoked."}


@router.post("/join", response_model=TeamOut)
def join_team(
    payload: JoinTeamRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    inv = db.query(Invitation).filter(Invitation.token == payload.token.strip()).first()
    if not inv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid invitation token.")
    if inv.status != "Pending":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invitation is {inv.status.lower()}.")

    exp = inv.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        inv.status = "Expired"
        db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation has expired.")

    if inv.invited_email.lower() != current_user.email.lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This invitation was issued for a different email address.",
        )

    existing = (
        db.query(TeamMember)
        .filter(TeamMember.team_id == inv.team_id, TeamMember.user_id == current_user.id)
        .first()
    )
    if not existing:
        db.add(TeamMember(team_id=inv.team_id, user_id=current_user.id, role=inv.role))

    inv.status = "Accepted"
    team = db.query(Team).filter(Team.id == inv.team_id).first()
    log_activity(
        db,
        actor_id=current_user.id,
        action="member_joined",
        entity_type="team",
        entity_id=inv.team_id,
        team_id=inv.team_id,
        description=f"{current_user.full_name} joined {team.name if team else 'team'}",
    )
    db.commit()
    return _serialize_team(db, team, current_user.id)


@router.get("/{team_id}/members", response_model=List[TeamMemberOut])
def get_team_members(
    team_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_team_membership(db, team_id, current_user.id)
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found.")
    return _serialize_team(db, team, current_user.id).members


@router.patch("/{team_id}/members/{member_id}/role", response_model=TeamMemberOut)
def update_member_role(
    team_id: str,
    member_id: str,
    payload: TeamMemberRoleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_team_leader(db, team_id, current_user.id)
    member = (
        db.query(TeamMember)
        .options(joinedload(TeamMember.user))
        .filter(TeamMember.id == member_id, TeamMember.team_id == team_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found.")

    if member.role == "Team Leader" and payload.role != "Team Leader":
        leader_count = (
            db.query(TeamMember)
            .filter(TeamMember.team_id == team_id, TeamMember.role == "Team Leader")
            .count()
        )
        if leader_count <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot demote the last Team Leader.",
            )

    member.role = payload.role
    db.commit()
    db.refresh(member)

    team = db.query(Team).filter(Team.id == team_id).first()
    for m in _serialize_team(db, team, current_user.id).members:
        if m.id == member_id:
            return m
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found.")


@router.delete("/{team_id}/members/{member_id}", status_code=status.HTTP_200_OK)
def remove_member(
    team_id: str,
    member_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_team_leader(db, team_id, current_user.id)
    member = (
        db.query(TeamMember)
        .filter(TeamMember.id == member_id, TeamMember.team_id == team_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found.")

    if member.role == "Team Leader":
        leader_count = (
            db.query(TeamMember)
            .filter(TeamMember.team_id == team_id, TeamMember.role == "Team Leader")
            .count()
        )
        if leader_count <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot remove the only Team Leader.",
            )

    db.delete(member)
    db.commit()
    return {"message": "Member removed from team."}
