import uuid
from datetime import datetime
from sqlalchemy import (
    Column, String, Integer, Float, Boolean, DateTime, Text, ForeignKey, Index
)
from sqlalchemy.orm import relationship
from app.models.database import Base

def generate_uuid() -> str:
    return str(uuid.uuid4())

class User(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    email = Column(String(255), unique=True, nullable=False)
    full_name = Column(String(128), default="Rupesh")
    role = Column(String(32), default="student")  # student | faculty
    password_hash = Column(String(256), nullable=True)
    timezone = Column(String(64), default="Asia/Kolkata", nullable=False)
    locale = Column(String(32), default="en_IN", nullable=False)
    quiet_hours_start = Column(String(8), default="22:00")
    quiet_hours_end = Column(String(8), default="08:00")
    mode = Column(String(32), default="autopilot")  # autopilot | ask_first | digest
    telegram_chat_id = Column(String(64), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    connectors = relationship("ConnectorModel", back_populates="user", cascade="all, delete-orphan")
    tasks = relationship("TaskModel", back_populates="user", cascade="all, delete-orphan")
    confirmations = relationship("PendingConfirmation", back_populates="user", cascade="all, delete-orphan")
    audit_logs = relationship("AuditLog", back_populates="user", cascade="all, delete-orphan")


class ConnectorModel(Base):
    __tablename__ = "connectors"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=False)
    type = Column(String(32), nullable=False)  # telegram, gmail, slack, whatsapp, ingest
    name = Column(String(128), default="")
    status = Column(String(32), default="active")  # active, disconnected, error
    encrypted_tokens = Column(Text, default="")
    scopes = Column(String(255), default="")
    last_cursor = Column(String(255), default=None, nullable=True)
    last_health_at = Column(DateTime, default=datetime.utcnow)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="connectors")
    channels = relationship("ChannelModel", back_populates="connector", cascade="all, delete-orphan")
    messages = relationship("MessageModel", back_populates="connector", cascade="all, delete-orphan")


class ChannelModel(Base):
    __tablename__ = "channels"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    connector_id = Column(String(64), ForeignKey("connectors.id"), nullable=False)
    external_id = Column(String(128), nullable=False)
    name = Column(String(255), nullable=False)
    type = Column(String(32), default="group")  # group, dm, channel
    monitored = Column(Boolean, default=True)
    default_assignee = Column(String(64), default=None, nullable=True)

    connector = relationship("ConnectorModel", back_populates="channels")


class MessageModel(Base):
    __tablename__ = "messages"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    connector_id = Column(String(64), ForeignKey("connectors.id"), nullable=False)
    channel_id = Column(String(128), nullable=True)
    channel_name = Column(String(255), nullable=True)
    external_id = Column(String(128), nullable=True)
    sender = Column(String(255), default="")
    ts = Column(DateTime, default=datetime.utcnow)
    text_hash = Column(String(64), nullable=True, index=True)
    raw_ref = Column(Text, nullable=True)  # minimal retention or reference
    processed_at = Column(DateTime, nullable=True)
    status = Column(String(32), default="pending")  # pending, processed, filtered_out, error

    connector = relationship("ConnectorModel", back_populates="messages")
    attachments = relationship("AttachmentModel", back_populates="message", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_connector_external", "connector_id", "external_id", unique=False),
    )


class AttachmentModel(Base):
    __tablename__ = "attachments"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    message_id = Column(String(64), ForeignKey("messages.id"), nullable=False)
    type = Column(String(32), nullable=False)  # pdf, image, docx, ics
    name = Column(String(255), nullable=False)
    storage_key = Column(String(255), nullable=True)
    text_hash = Column(String(64), nullable=True)
    extracted_text = Column(Text, nullable=True)
    expires_at = Column(DateTime, nullable=True)

    message = relationship("MessageModel", back_populates="attachments")


class TaskModel(Base):
    __tablename__ = "tasks"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, default="")
    type = Column(String(32), default="deadline")  # deadline, meeting, event, exam, task
    due_at = Column(DateTime, nullable=True)
    start_at = Column(DateTime, nullable=True)
    all_day = Column(Boolean, default=False)
    timezone = Column(String(64), default="Asia/Kolkata")
    status = Column(String(32), default="open")  # open, done, cancelled, snoozed
    priority = Column(String(16), default="medium")  # high, medium, low
    confidence = Column(Float, default=1.0)
    assigned_to = Column(String(32), default="me")  # me, everyone, someone_else, unknown
    calendar_provider = Column(String(32), default="none")  # google, outlook, ics, none
    calendar_event_id = Column(String(255), nullable=True)
    source_message_id = Column(String(64), nullable=True)
    source_channel = Column(String(128), default="")
    source_quote = Column(Text, default="")
    permalink = Column(String(512), nullable=True)
    dedupe_hash = Column(String(64), nullable=True, index=True)
    version = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="tasks")
    reminders = relationship("ReminderModel", back_populates="task", cascade="all, delete-orphan")
    history = relationship("TaskHistory", back_populates="task", cascade="all, delete-orphan")
    sources = relationship("TaskSource", back_populates="task", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_user_due", "user_id", "due_at"),
    )


class TaskSource(Base):
    __tablename__ = "task_sources"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    task_id = Column(String(64), ForeignKey("tasks.id"), nullable=False)
    message_id = Column(String(64), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    task = relationship("TaskModel", back_populates="sources")


class TaskHistory(Base):
    __tablename__ = "task_history"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    task_id = Column(String(64), ForeignKey("tasks.id"), nullable=False)
    change = Column(String(64), nullable=False)  # created, updated, status_changed, rescheduled, cancelled
    old_value = Column(Text, nullable=True)
    new_value = Column(Text, nullable=True)
    by = Column(String(16), default="agent")  # agent | user
    ts = Column(DateTime, default=datetime.utcnow)

    task = relationship("TaskModel", back_populates="history")


class ReminderModel(Base):
    __tablename__ = "reminders"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    task_id = Column(String(64), ForeignKey("tasks.id"), nullable=False)
    fire_at = Column(DateTime, nullable=False, index=True)
    channel = Column(String(32), default="telegram")  # telegram, email, push
    status = Column(String(32), default="pending")  # pending, sent, acked, snoozed
    attempt = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    task = relationship("TaskModel", back_populates="reminders")

    __table_args__ = (
        Index("ix_status_fire", "status", "fire_at"),
    )


class PendingConfirmation(Base):
    __tablename__ = "pending_confirmations"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=False)
    task_draft_json = Column(Text, nullable=False)
    status = Column(String(32), default="pending")  # pending, accepted, rejected, expired
    expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="confirmations")


class AuditLog(Base):
    __tablename__ = "audit_log"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    user_id = Column(String(64), ForeignKey("users.id"), nullable=True)
    event = Column(String(64), nullable=False)
    details_json = Column(Text, default="{}")
    ts = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="audit_logs")


class PromptRun(Base):
    __tablename__ = "prompt_runs"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    message_id = Column(String(64), nullable=True)
    prompt_version = Column(String(32), default="v1.0")
    model = Column(String(64), default="default")
    tokens = Column(Integer, default=0)
    latency_ms = Column(Integer, default=0)
    output_json = Column(Text, default="{}")
    ts = Column(DateTime, default=datetime.utcnow)


class JobQueue(Base):
    """Durable ingestion job queue with retries and dead-letter support (PDF Section 7)."""
    __tablename__ = "job_queue"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    message_id = Column(String(64), nullable=False, index=True)
    user_id = Column(String(64), nullable=False)
    payload_json = Column(Text, nullable=False)
    status = Column(String(32), default="pending", index=True)  # pending | processing | completed | dead_letter
    attempts = Column(Integer, default=0)
    max_attempts = Column(Integer, default=3)
    next_retry_at = Column(DateTime, default=datetime.utcnow, index=True)
    last_error = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class FacultyAnnouncement(Base):
    """Direct Faculty-to-Student communications, notices, and deadlines."""
    __tablename__ = "faculty_announcements"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    faculty_id = Column(String(64), ForeignKey("users.id"), nullable=False)
    faculty_name = Column(String(128), default="Faculty")
    faculty_email = Column(String(255), default="")
    course_code = Column(String(64), default="General")
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    target_student_email = Column(String(255), nullable=True)  # None or 'all' => all students
    due_at = Column(DateTime, nullable=True)
    priority = Column(String(16), default="high")  # high | medium | low
    tasks_created = Column(Integer, default=0)
    students_notified = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

