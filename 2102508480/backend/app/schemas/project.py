from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.auth import UserSummary


class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    description: Optional[str] = Field(None, max_length=4000)
    category: str = Field("Software Engineering", min_length=2, max_length=80)
    start_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    team_id: str
    priority: str = Field("Medium", pattern="^(Low|Medium|High|Critical)$")
    status: str = Field("Planning", pattern="^(Planning|Active|On Hold|Completed)$")
    member_ids: Optional[List[str]] = None


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=160)
    description: Optional[str] = Field(None, max_length=4000)
    category: Optional[str] = Field(None, min_length=2, max_length=80)
    start_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    priority: Optional[str] = Field(None, pattern="^(Low|Medium|High|Critical)$")
    status: Optional[str] = Field(None, pattern="^(Planning|Active|On Hold|Completed)$")


class ProjectMemberAdd(BaseModel):
    user_id: str
    role: str = Field("Member", max_length=40)


class MilestoneCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    description: Optional[str] = Field(None, max_length=1000)
    due_date: Optional[datetime] = None


class MilestoneUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=160)
    description: Optional[str] = Field(None, max_length=1000)
    due_date: Optional[datetime] = None
    is_completed: Optional[bool] = None


class MilestoneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    project_id: str
    title: str
    description: Optional[str] = None
    due_date: Optional[datetime] = None
    is_completed: bool
    created_at: datetime


class ProjectMemberOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    role: str
    added_at: datetime
    user: UserSummary


class ProjectStats(BaseModel):
    total_tasks: int = 0
    completed_tasks: int = 0
    in_progress_tasks: int = 0
    in_review_tasks: int = 0
    todo_tasks: int = 0
    overdue_tasks: int = 0
    completion_percentage: float = 0.0


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: Optional[str] = None
    category: str
    start_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    status: str
    priority: str
    team_id: str
    team_name: Optional[str] = None
    created_by: str
    created_at: datetime
    updated_at: datetime
    my_team_role: Optional[str] = None
    stats: ProjectStats = Field(default_factory=ProjectStats)
    members: List[ProjectMemberOut] = []
    milestones: List[MilestoneOut] = []
