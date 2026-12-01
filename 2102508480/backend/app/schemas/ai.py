from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=6000)
    conversation_id: Optional[str] = None
    project_id: Optional[str] = None
    confirm_action: bool = False


class ChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: str
    role: str
    content: str
    structured_payload: Optional[Dict[str, Any]] = None
    token_usage: Optional[Dict[str, Any]] = None
    created_at: datetime


class ChatConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    project_id: Optional[str] = None
    title: str
    created_at: datetime
    updated_at: datetime
    messages: List[ChatMessageOut] = []


class ChatResponse(BaseModel):
    conversation_id: str
    reply: str
    message: ChatMessageOut
    structured_payload: Optional[Dict[str, Any]] = None
    requires_confirmation: bool = False
    pending_action: Optional[Dict[str, Any]] = None
    tool_actions_executed: List[str] = []


class GeneratePlanRequest(BaseModel):
    project_id: Optional[str] = None
    project_name: Optional[str] = Field(None, max_length=160)
    project_description: str = Field(..., min_length=10, max_length=3000)
    team_size: int = Field(4, ge=1, le=50)
    duration_days: int = Field(20, ge=1, le=365)
    start_date: Optional[datetime] = None
    deadline: Optional[datetime] = None


class PlannedTaskItem(BaseModel):
    title: str
    description: str
    phase: str
    priority: str = Field("Medium", pattern="^(Low|Medium|High|Critical)$")
    estimated_hours: float = 4.0
    duration_days: int = 2
    dependencies: List[str] = []
    suggested_deadline: Optional[str] = None


class PlannedMilestone(BaseModel):
    title: str
    description: str
    due_date: Optional[str] = None


class ProjectPlanOutput(BaseModel):
    summary: str
    phases: List[str]
    tasks: List[PlannedTaskItem]
    milestones: List[PlannedMilestone] = []
    schedule_notes: Optional[str] = None
    warnings: List[str] = []


class GenerateTasksRequest(BaseModel):
    project_id: str
    prompt: str = Field(..., min_length=5, max_length=2000)
    count: int = Field(8, ge=1, le=25)


class GeneratedTasksOutput(BaseModel):
    tasks: List[PlannedTaskItem]


class AssignTasksRequest(BaseModel):
    project_id: str
    instructions: Optional[str] = Field(None, max_length=1000)


class SuggestedAssignmentItem(BaseModel):
    task_id: str
    task_title: str
    recommended_user_id: Optional[str] = None
    recommended_user_name: str
    reason: str
    current_workload_hours: float = 0.0


class AssignTasksOutput(BaseModel):
    strategy_summary: str
    assignments: List[SuggestedAssignmentItem]


class SuggestDeadlinesRequest(BaseModel):
    project_id: str
    target_deadline: Optional[datetime] = None


class SuggestedDeadlineItem(BaseModel):
    task_id: str
    task_title: str
    suggested_start_date: Optional[str] = None
    suggested_deadline: str
    rationale: str


class SuggestDeadlinesOutput(BaseModel):
    schedule_summary: str
    warnings: List[str] = []
    deadlines: List[SuggestedDeadlineItem]


class ProjectSummaryRequest(BaseModel):
    project_id: str


class RiskItem(BaseModel):
    title: str
    severity: str = Field(..., pattern="^(Low|Medium|High|Critical)$")
    description: str
    recommendation: str


class RiskAnalysisOutput(BaseModel):
    overall_health: str
    risks: List[RiskItem]
    recommendations: List[str]


class MeetingNotesRequest(BaseModel):
    project_id: str
    title: Optional[str] = Field("Team Sync Notes", max_length=180)
    raw_notes: str = Field(..., min_length=10, max_length=10000)


class ExtractedMeetingTask(BaseModel):
    title: str
    description: str
    assigned_member_name: Optional[str] = None
    assigned_user_id: Optional[str] = None
    suggested_deadline: Optional[str] = None
    priority: str = Field("Medium", pattern="^(Low|Medium|High|Critical)$")


class MeetingNotesOutput(BaseModel):
    summary: str
    tasks: List[ExtractedMeetingTask]
    note_id: Optional[str] = None


class BulkTaskSaveItem(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: Optional[str] = None
    priority: str = Field("Medium", pattern="^(Low|Medium|High|Critical)$")
    status: str = Field("To Do", pattern="^(To Do|In Progress|In Review|Completed)$")
    assigned_to: Optional[str] = None
    deadline: Optional[datetime] = None
    estimated_effort_hours: Optional[float] = None


class BulkTaskSaveRequest(BaseModel):
    project_id: str
    tasks: List[BulkTaskSaveItem]
    milestones: Optional[List[PlannedMilestone]] = None


class ApplyAssignmentsRequest(BaseModel):
    project_id: str
    assignments: List[Dict[str, Optional[str]]]


class ApplyDeadlinesRequest(BaseModel):
    project_id: str
    deadlines: List[Dict[str, Optional[str]]]
