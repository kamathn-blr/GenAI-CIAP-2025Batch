from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.schemas.auth import UserSummary


class TeamCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = Field(None, max_length=1000)


class TeamUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=120)
    description: Optional[str] = Field(None, max_length=1000)


class TeamInviteRequest(BaseModel):
    email: EmailStr
    role: str = Field("Team Member", pattern="^(Team Leader|Team Member)$")
    expires_in_hours: int = Field(72, ge=1, le=720)


class TeamMemberRoleUpdate(BaseModel):
    role: str = Field(..., pattern="^(Team Leader|Team Member)$")


class JoinTeamRequest(BaseModel):
    token: str = Field(..., min_length=10)


class TeamMemberOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    team_id: str
    user_id: str
    role: str
    joined_at: datetime
    user: UserSummary
    active_task_count: int = 0
    completed_task_count: int = 0


class InvitationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    team_id: str
    invited_email: EmailStr
    role: str
    token: str
    status: str
    expires_at: datetime
    created_at: datetime
    invite_url: Optional[str] = None
    email_sent: bool = False


class TeamOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: Optional[str] = None
    created_by: str
    created_at: datetime
    updated_at: datetime
    member_count: int = 0
    project_count: int = 0
    my_role: Optional[str] = None
    members: List[TeamMemberOut] = []
