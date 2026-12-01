from datetime import datetime
from typing import Optional, List, Literal, Any, Dict
from pydantic import BaseModel, Field, field_validator

# ----------------- Unified Message Schemas (PDF Section 6 & 24.1) -----------------

class AttachmentSchema(BaseModel):
    type: str  # pdf, image, docx, ics, spreadsheet
    name: str
    ref: Optional[str] = None
    extracted_text: Optional[str] = None

class ChannelInfo(BaseModel):
    id: str
    name: str
    type: str = "group"  # group, dm, channel

class SenderInfo(BaseModel):
    id: str
    name: str
    is_self: bool = False

class UnifiedMessage(BaseModel):
    id: str
    user_id: str = "default-user"
    connector_id: str
    source: str  # telegram, gmail, slack, whatsapp, ingest
    channel: ChannelInfo
    sender: SenderInfo
    timestamp: datetime
    text: str = ""
    language: str = "en"
    reply_to: Optional[str] = None
    thread_id: Optional[str] = None
    attachments: List[AttachmentSchema] = []
    permalink: Optional[str] = None
    raw_hash: Optional[str] = None

# ----------------- AI Extraction Schemas (PDF Section 9.2) -----------------

class ExtractedItem(BaseModel):
    action: Literal["create", "update", "cancel", "none"] = "create"
    type: Literal["deadline", "meeting", "event", "exam", "task"] = "deadline"
    title: str
    description: Optional[str] = ""
    start_datetime: Optional[str] = None
    due_datetime: Optional[str] = None
    all_day: bool = False
    duration_minutes: Optional[int] = None
    timezone: Optional[str] = "Asia/Kolkata"
    location_or_link: Optional[str] = None
    recurrence: Optional[str] = None
    assigned_to: Literal["everyone", "me", "someone_else", "unknown"] = "me"
    matches_existing_task_id: Optional[str] = None
    ambiguities: List[str] = []
    confidence: float = 1.0
    source_quote: str = ""

    @field_validator("assigned_to", mode="before")
    @classmethod
    def normalize_assigned_to(cls, v: Any) -> str:
        if not v:
            return "me"
        s = str(v).strip().lower()
        if s in ("user", "self", "me", "i"):
            return "me"
        if s in ("everyone", "all", "group", "students"):
            return "everyone"
        if s == "someone_else":
            return "someone_else"
        return "unknown"

class ExtractionResponse(BaseModel):
    items: List[ExtractedItem] = []

# ----------------- Decision Engine Schemas (PDF Section 10) -----------------

class DecisionResult(BaseModel):
    action: Literal["auto_add", "ask_user", "update_existing", "cancel_existing", "ignore", "log_only"]
    reason: str
    item: ExtractedItem
    target_task_id: Optional[str] = None
    conflict_detected: bool = False
    conflict_details: Optional[str] = None
    dedupe_hash: Optional[str] = None

# ----------------- Task & Reminder Schemas -----------------

class TaskHistoryItem(BaseModel):
    id: str
    change: str
    old_value: Optional[str]
    new_value: Optional[str]
    by: str
    ts: datetime

class ReminderResponse(BaseModel):
    id: str
    task_id: str
    fire_at: datetime
    channel: str
    status: str
    attempt: int

class TaskResponse(BaseModel):
    id: str
    user_id: str
    title: str
    description: Optional[str]
    type: str
    due_at: Optional[datetime]
    start_at: Optional[datetime]
    all_day: bool
    timezone: str
    status: str
    priority: str
    confidence: float
    assigned_to: str
    calendar_provider: str
    calendar_event_id: Optional[str]
    source_message_id: Optional[str]
    source_channel: Optional[str]
    source_quote: Optional[str]
    permalink: Optional[str]
    dedupe_hash: Optional[str]
    version: int
    created_at: datetime
    updated_at: datetime
    reminders: List[ReminderResponse] = []
    history: List[TaskHistoryItem] = []

class TaskCreate(BaseModel):
    title: str
    description: Optional[str] = ""
    type: str = "deadline"
    due_at: Optional[datetime] = None
    start_at: Optional[datetime] = None
    all_day: bool = False
    timezone: str = "Asia/Kolkata"
    priority: str = "medium"
    source_quote: Optional[str] = ""
    permalink: Optional[str] = None

class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None  # open, done, cancelled, snoozed
    due_at: Optional[datetime] = None
    priority: Optional[str] = None
    snooze_hours: Optional[int] = None

class ConfirmationCardResponse(BaseModel):
    id: str
    user_id: str
    draft: ExtractedItem
    status: str
    expires_at: Optional[datetime]
    created_at: datetime

# ----------------- Connector & Settings Schemas -----------------

class ConnectorCreate(BaseModel):
    type: str  # telegram, gmail, slack, whatsapp, ingest
    name: Optional[str] = None
    tokens: Optional[str] = None
    scopes: Optional[str] = None

class ConnectorResponse(BaseModel):
    id: str
    type: str
    name: str
    status: str
    scopes: str
    last_health_at: datetime
    created_at: datetime

class UserSettingsResponse(BaseModel):
    id: str
    email: str
    timezone: str
    locale: str
    mode: str  # autopilot, ask_first, digest
    quiet_hours_start: str
    quiet_hours_end: str

class SettingsUpdate(BaseModel):
    timezone: Optional[str] = None
    locale: Optional[str] = None
    mode: Optional[str] = None
    quiet_hours_start: Optional[str] = None
    quiet_hours_end: Optional[str] = None
