from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.auth import UserSummary


class TaskCreate(BaseModel):
    project_id: str
    title: str = Field(..., min_length=2, max_length=200)
    description: Optional[str] = Field(None, max_length=4000)
    assigned_to: Optional[str] = None
    priority: str = Field("Medium", pattern="^(Low|Medium|High|Critical)$")
    status: str = Field("To Do", pattern="^(To Do|In Progress|In Review|Completed)$")
    start_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    estimated_effort_hours: Optional[float] = Field(None, ge=0, le=1000)
    actual_effort_hours: Optional[float] = Field(None, ge=0, le=1000)
    dependency_ids: Optional[List[str]] = None


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    description: Optional[str] = Field(None, max_length=4000)
    assigned_to: Optional[str] = None
    priority: Optional[str] = Field(None, pattern="^(Low|Medium|High|Critical)$")
    status: Optional[str] = Field(None, pattern="^(To Do|In Progress|In Review|Completed)$")
    start_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    estimated_effort_hours: Optional[float] = Field(None, ge=0, le=1000)
    actual_effort_hours: Optional[float] = Field(None, ge=0, le=1000)
    dependency_ids: Optional[List[str]] = None


class TaskStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(To Do|In Progress|In Review|Completed)$")


class TaskCommentCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


class TaskCommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    task_id: str
    user_id: str
    content: str
    created_at: datetime
    author: UserSummary


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    project_id: str
    project_name: Optional[str] = None
    title: str
    description: Optional[str] = None
    assigned_to: Optional[str] = None
    assignee: Optional[UserSummary] = None
    created_by: str
    priority: str
    status: str
    start_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    estimated_effort_hours: Optional[float] = None
    actual_effort_hours: Optional[float] = None
    completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    comment_count: int = 0
    dependency_ids: List[str] = []
    is_overdue: bool = False
