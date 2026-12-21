import json
import uuid
from datetime import datetime, timedelta
from typing import List, Optional, Dict, Any
from urllib.parse import urlencode
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, UploadFile, File
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.models.database import get_db
from app.models.entities import (
    User, ConnectorModel, ChannelModel, TaskModel, TaskHistory,
    ReminderModel, PendingConfirmation, AuditLog, MessageModel, JobQueue,
    FacultyAnnouncement
)
from app.models.schemas import (
    TaskResponse, TaskCreate, TaskUpdate, ConfirmationCardResponse,
    ConnectorCreate, ConnectorResponse, UserSettingsResponse, SettingsUpdate,
    UnifiedMessage, ChannelInfo, SenderInfo, ExtractedItem
)
from app.pipeline.filter import should_process_message
from app.pipeline.context import build_extraction_context
from app.ai.extractor import AIExtractor
from app.decision.engine import DecisionEngine
from app.calendar.ics import ICSCalendarProvider
from app.calendar.google import (
    GoogleCalendarProvider, get_user_gcal_provider, sync_task_to_calendar,
    exchange_google_oauth_code
)
from app.reminders.ladder import schedule_reminders_for_task
from app.core.security import (
    encrypt_token, decrypt_token, hash_password, verify_password,
    create_session_token, verify_session_token, create_telegram_link_code
)

router = APIRouter(prefix="/v1", tags=["V1 API"])

extractor = AIExtractor()
decision_engine = DecisionEngine()
ics_provider = ICSCalendarProvider()
gcal_provider = GoogleCalendarProvider()


def _extract_session_token(request: Request) -> Optional[str]:
    auth_header = request.headers.get("authorization") or ""
    if auth_header.lower().startswith("bearer "):
        return auth_header.split(" ", 1)[1].strip()
    return request.cookies.get("uda_session")


def resolve_user(request: Request, db: Session, strict: bool = False) -> User:
    """Resolve authenticated user from cookie/Bearer token; fall back to default-user for unauthenticated legacy API callers when strict=False."""
    token = _extract_session_token(request)
    if token:
        payload = verify_session_token(token)
        if not payload or not payload.get("uid"):
            raise HTTPException(status_code=401, detail="Invalid or expired session. Please log in again.")
        user = db.query(User).filter_by(id=payload["uid"]).first()
        if not user:
            raise HTTPException(status_code=401, detail="Authenticated user not found.")
        return user

    if strict:
        raise HTTPException(status_code=401, detail="Authentication required. Please log in.")

    user = db.query(User).filter_by(id="default-user").first()
    if not user:
        raise HTTPException(status_code=404, detail="Default user not found")
    return user


def _serialize_user(user: User) -> Dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name or user.email.split("@")[0],
        "role": user.role or "student",
        "timezone": user.timezone,
        "locale": user.locale,
        "mode": user.mode,
        "chat_linked": bool(user.telegram_chat_id),
    }


# ----------------- Authentication (One-Time Password Login) -----------------

@router.post("/auth/login")
def login_user(payload: Dict[str, Any], response: Response, db: Session = Depends(get_db)):
    """Authenticate student or faculty once with email & password and issue a persistent 30-day session."""
    email = (payload.get("email") or "").strip().lower()
    password = payload.get("password") or ""
    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password are required.")

    user = db.query(User).filter(User.email.ilike(email)).first()
    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_session_token(user.id, user.role or "student")
    response.set_cookie(
        key="uda_session",
        value=token,
        max_age=30 * 24 * 3600,
        httponly=True,
        samesite="lax",
    )
    return {"status": "authenticated", "access_token": token, "user": _serialize_user(user)}


@router.post("/auth/register")
def register_user(payload: Dict[str, Any], response: Response, db: Session = Depends(get_db)):
    """Register a new student or faculty account with salted PBKDF2 password hashing."""
    email = (payload.get("email") or "").strip().lower()
    password = payload.get("password") or ""
    full_name = (payload.get("full_name") or "").strip() or (email.split("@")[0] if email else "Student")
    role = (payload.get("role") or "student").strip().lower()
    if role not in ("student", "faculty"):
        role = "student"

    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")
    if db.query(User).filter(User.email.ilike(email)).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    from app.core.config import settings
    user = User(
        id=str(uuid.uuid4()),
        email=email,
        full_name=full_name,
        role=role,
        password_hash=hash_password(password),
        timezone=settings.DEFAULT_TIMEZONE,
        locale=settings.DEFAULT_LOCALE,
        mode="autopilot",
        quiet_hours_start=settings.QUIET_HOURS_START,
        quiet_hours_end=settings.QUIET_HOURS_END,
    )
    db.add(user)
    db.commit()

    token = create_session_token(user.id, role)
    response.set_cookie(
        key="uda_session",
        value=token,
        max_age=30 * 24 * 3600,
        httponly=True,
        samesite="lax",
    )
    return {"status": "registered", "access_token": token, "user": _serialize_user(user)}


@router.post("/auth/logout")
def logout_user(response: Response):
    response.delete_cookie("uda_session")
    return {"status": "logged_out"}


@router.get("/auth/me")
def get_authenticated_me(request: Request, db: Session = Depends(get_db)):
    """Verify whether the current browser/client has an authenticated session."""
    user = resolve_user(request, db, strict=True)
    return _serialize_user(user)

# ----------------- Dashboard Stats -----------------

@router.get("/stats")
def get_dashboard_stats(request: Request, db: Session = Depends(get_db)):
    """Summary metrics for the dashboard header."""
    user = resolve_user(request, db)

    open_tasks_count = db.query(TaskModel).filter(TaskModel.user_id == user.id, TaskModel.status == "open").count()
    done_tasks_count = db.query(TaskModel).filter(TaskModel.user_id == user.id, TaskModel.status == "done").count()
    pending_conf_count = db.query(PendingConfirmation).filter(PendingConfirmation.user_id == user.id, PendingConfirmation.status == "pending").count()
    connectors_count = db.query(ConnectorModel).filter(ConnectorModel.user_id == user.id).count()
    total_messages = db.query(MessageModel).count()
    announcements_count = (
        db.query(FacultyAnnouncement)
        .filter(
            (FacultyAnnouncement.target_student_email == None)
            | (FacultyAnnouncement.target_student_email == "")
            | (FacultyAnnouncement.target_student_email == "all")
            | (FacultyAnnouncement.target_student_email == user.email)
            | (FacultyAnnouncement.faculty_id == user.id)
        )
        .count()
    )

    now = datetime.utcnow()
    upcoming_3days = (
        db.query(TaskModel)
        .filter(TaskModel.user_id == user.id, TaskModel.status == "open", TaskModel.due_at >= now, TaskModel.due_at <= now + timedelta(days=3))
        .count()
    )

    return {
        "open_tasks": open_tasks_count,
        "done_tasks": done_tasks_count,
        "pending_confirmations": pending_conf_count,
        "active_connectors": connectors_count,
        "total_messages_processed": total_messages,
        "upcoming_3days": upcoming_3days,
        "announcements_count": announcements_count,
        "user_mode": user.mode,
        "timezone": user.timezone,
        "role": user.role or "student"
    }

# ----------------- Connectors (Section 15) -----------------

@router.get("/connectors")
def list_connectors(request: Request, db: Session = Depends(get_db)):
    """List Telegram Bot connector and its genuine connection status (PDF Section 5.4 & 15)."""
    from app.connectors.telegram import TelegramConnector
    from app.core.config import settings

    user = resolve_user(request, db)
    model = db.query(ConnectorModel).filter_by(user_id=user.id, type="telegram").first()
    if not model and user.id != "default-user":
        model = db.query(ConnectorModel).filter_by(user_id="default-user", type="telegram").first()
    token = decrypt_token(model.encrypted_tokens) if (model and model.encrypted_tokens) else settings.TELEGRAM_BOT_TOKEN

    is_configured = bool(token)
    bot_username = None
    can_read_groups = False
    if token:
        res = TelegramConnector().test_connection(token)
        if res.get("ok"):
            bot_username = res.get("bot_username")
            can_read_groups = res.get("can_read_all_group_messages", False)

    chat_linked = bool(user.telegram_chat_id or (settings.TELEGRAM_CHAT_ID if user.id == "default-user" else ""))
    link_code = create_telegram_link_code(user.id)
    link_url = f"https://t.me/{bot_username}?start={link_code}" if bot_username else None

    return [{
        "type": "telegram",
        "name": "Telegram Bot API",
        "desc": "Official Bot API. Multiple users can share this bot: link your account once to get private deadlines, calendar sync & reminders.",
        "icon": "send",
        "official": True,
        "auth_type": "bot_token",
        "id": model.id if model else None,
        "status": "active" if is_configured else "not_configured",
        "is_configured": is_configured,
        "bot_username": bot_username,
        "can_read_all_group_messages": can_read_groups,
        "chat_linked": chat_linked,
        "telegram_link_url": link_url,
        "telegram_login_cmd": f"/login {user.email} <your_password>",
        "last_health_at": model.last_health_at.isoformat() if (model and model.last_health_at) else None
    }]

@router.post("/connectors/telegram/test-message")
def send_telegram_test_ping(request: Request, db: Session = Depends(get_db)):
    """Send a real test message to the user's linked Telegram chat."""
    from app.core.config import settings
    from app.reminders.notifiers import TelegramNotifier

    user = resolve_user(request, db)
    model = db.query(ConnectorModel).filter_by(user_id=user.id, type="telegram").first()
    if not model and user.id != "default-user":
        model = db.query(ConnectorModel).filter_by(user_id="default-user", type="telegram").first()
    token = decrypt_token(model.encrypted_tokens) if (model and model.encrypted_tokens) else settings.TELEGRAM_BOT_TOKEN
    chat_id = user.telegram_chat_id or (settings.TELEGRAM_CHAT_ID if user.id == "default-user" else "")

    if not token:
        raise HTTPException(status_code=400, detail="Telegram Bot Token is not configured yet.")
    if not chat_id:
        raise HTTPException(status_code=400, detail="No Telegram chat linked to your account yet. Click 'Link My Telegram Account' or send /login <email> <password> in Telegram!")

    ok = TelegramNotifier().send_text(
        "✅ *Universal Deadline Agent is LIVE!*\n\nSend or forward any deadline message here (or add me to a group) and I will note it down and add it to your calendar automatically.",
        chat_id=chat_id,
        bot_token=token
    )
    if not ok:
        raise HTTPException(status_code=502, detail="Failed to send message via Telegram Bot API.")
    return {"status": "sent", "chat_id": chat_id}

@router.post("/connectors/{connector_type}/configure")
def configure_connector(connector_type: str, payload: Dict[str, Any], request: Request, db: Session = Depends(get_db)):
    """Authenticate and save genuine API credentials for a source connector (PDF Section 5.4)."""
    user = resolve_user(request, db)
    token = payload.get("token", "").strip()
    
    extra_info = {}
    if connector_type == "telegram" and token:
        from app.connectors.telegram import TelegramConnector
        tc = TelegramConnector()
        test_res = tc.test_connection(token)
        if not test_res.get("ok"):
            raise HTTPException(status_code=400, detail=f"Telegram validation failed: {test_res.get('error')}")
        extra_info["bot_username"] = test_res.get("bot_username")
        extra_info["bot_name"] = test_res.get("bot_name")

    conn = db.query(ConnectorModel).filter_by(user_id=user.id, type=connector_type).first()
    if not conn:
        conn = ConnectorModel(
            id=str(uuid.uuid4()),
            user_id=user.id,
            type=connector_type,
            name=payload.get("name") or f"{connector_type.capitalize()} Connector",
            status="active",
            encrypted_tokens=encrypt_token(token),
            scopes=payload.get("scopes", "read,webhook")
        )
        db.add(conn)
    else:
        conn.encrypted_tokens = encrypt_token(token)
        conn.status = "active"
        conn.last_health_at = datetime.utcnow()
    
    db.commit()
    return {"status": "connected", "type": connector_type, **extra_info}

@router.post("/connectors")
def create_connector(payload: ConnectorCreate, request: Request, db: Session = Depends(get_db)):
    user = resolve_user(request, db)
    conn = ConnectorModel(
        id=str(uuid.uuid4()),
        user_id=user.id,
        type=payload.type,
        name=payload.name or f"{payload.type.capitalize()} Connector",
        status="active",
        encrypted_tokens=encrypt_token(payload.tokens or ""),
        scopes=payload.scopes or "read,webhook"
    )
    db.add(conn)
    db.commit()
    db.refresh(conn)
    return conn

@router.delete("/connectors/{conn_id}")
def delete_connector(conn_id: str, db: Session = Depends(get_db)):
    conn = db.query(ConnectorModel).filter(ConnectorModel.id == conn_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connector not found")
    db.delete(conn)
    db.commit()
    return {"status": "deleted", "id": conn_id}

@router.get("/connectors/{conn_id}/channels")
def list_connector_channels(conn_id: str, db: Session = Depends(get_db)):
    channels = db.query(ChannelModel).filter(ChannelModel.connector_id == conn_id).all()
    return channels

# ----------------- Tasks (Section 15) -----------------

@router.get("/tasks")
def list_tasks(
    request: Request,
    status: Optional[str] = None,
    from_date: Optional[str] = Query(None, alias="from"),
    type: Optional[str] = None,
    db: Session = Depends(get_db)
):
    user = resolve_user(request, db)
    query = db.query(TaskModel).filter(TaskModel.user_id == user.id)

    if status:
        query = query.filter(TaskModel.status == status)
    if type:
        query = query.filter(TaskModel.type == type)
    if from_date:
        try:
            dt = datetime.fromisoformat(from_date)
            query = query.filter(TaskModel.due_at >= dt)
        except Exception:
            pass

    tasks = query.order_by(TaskModel.due_at.asc()).all()
    
    results = []
    for t in tasks:
        results.append({
            "id": t.id,
            "title": t.title,
            "description": t.description,
            "type": t.type,
            "due_at": t.due_at.isoformat() if t.due_at else None,
            "start_at": t.start_at.isoformat() if t.start_at else None,
            "all_day": t.all_day,
            "timezone": t.timezone,
            "status": t.status,
            "priority": t.priority,
            "confidence": t.confidence,
            "assigned_to": t.assigned_to,
            "calendar_provider": t.calendar_provider,
            "calendar_event_id": t.calendar_event_id,
            "source_channel": t.source_channel,
            "source_quote": t.source_quote,
            "permalink": t.permalink,
            "version": t.version,
            "created_at": t.created_at.isoformat() if t.created_at else None,
            "reminders_count": len(t.reminders)
        })
    return results

@router.post("/tasks")
def create_manual_task(payload: TaskCreate, request: Request, db: Session = Depends(get_db)):
    user = resolve_user(request, db)
    task = TaskModel(
        id=str(uuid.uuid4()),
        user_id=user.id,
        title=payload.title,
        description=payload.description or "",
        type=payload.type,
        due_at=payload.due_at.replace(tzinfo=None) if payload.due_at else None,
        start_at=payload.start_at.replace(tzinfo=None) if payload.start_at else None,
        all_day=payload.all_day,
        timezone=payload.timezone or user.timezone,
        priority=payload.priority,
        status="open",
        confidence=1.0,
        assigned_to="me",
        source_channel="Manual",
        source_quote=payload.source_quote or "Created manually"
    )
    db.add(task)
    db.commit()

    # Sync to Google Calendar if connected (with email/popup notifications)
    sync_task_to_calendar(db, user, task)

    # Schedule reminders
    schedule_reminders_for_task(db, task, user)

    return {"status": "created", "task_id": task.id, "title": task.title, "calendar_provider": task.calendar_provider}

@router.patch("/tasks/{task_id}")
def update_task(task_id: str, payload: TaskUpdate, db: Session = Depends(get_db)):
    task = db.query(TaskModel).filter(TaskModel.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    old_status = task.status
    if payload.title is not None:
        task.title = payload.title
    if payload.description is not None:
        task.description = payload.description
    if payload.status is not None:
        task.status = payload.status
    if payload.priority is not None:
        task.priority = payload.priority
    if payload.due_at is not None:
        task.due_at = payload.due_at.replace(tzinfo=None)

    # Handle Snooze
    if payload.snooze_hours and payload.snooze_hours > 0:
        if task.due_at:
            task.due_at += timedelta(hours=payload.snooze_hours)
        task.status = "open"

    task.version += 1
    task.updated_at = datetime.utcnow()

    history = TaskHistory(
        task_id=task.id,
        change="updated" if old_status == task.status else f"status_{task.status}",
        old_value=old_status,
        new_value=task.status,
        by="user"
    )
    db.add(history)
    db.commit()

    if task.calendar_event_id and not task.calendar_event_id.startswith("gcal_"):
        task_owner = db.query(User).filter_by(id=task.user_id).first()
        get_user_gcal_provider(db, task_owner).update_event(
            task.calendar_event_id, task, attendee_email=task_owner.email if task_owner else None
        )

    return {"status": "updated", "task_id": task.id, "new_status": task.status}

@router.delete("/tasks/{task_id}")
def delete_task(task_id: str, db: Session = Depends(get_db)):
    task = db.query(TaskModel).filter(TaskModel.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    if task.calendar_event_id and not task.calendar_event_id.startswith("gcal_"):
        task_owner = db.query(User).filter_by(id=task.user_id).first()
        get_user_gcal_provider(db, task_owner).delete_event(task.calendar_event_id)
    db.delete(task)
    db.commit()
    return {"status": "deleted", "task_id": task_id}

# ----------------- Confirmations / Inbox Review (Section 14 & 15) -----------------

@router.get("/confirmations")
def list_pending_confirmations(request: Request, db: Session = Depends(get_db)):
    user = resolve_user(request, db)
    confs = (
        db.query(PendingConfirmation)
        .filter(PendingConfirmation.user_id == user.id, PendingConfirmation.status == "pending")
        .order_by(PendingConfirmation.created_at.desc())
        .all()
    )
    results = []
    for c in confs:
        try:
            draft_data = json.loads(c.task_draft_json)
        except Exception:
            draft_data = {}
        results.append({
            "id": c.id,
            "status": c.status,
            "created_at": c.created_at.isoformat() if c.created_at else None,
            "expires_at": c.expires_at.isoformat() if c.expires_at else None,
            "draft": draft_data
        })
    return results

@router.post("/confirmations/{conf_id}/accept")
def accept_confirmation(conf_id: str, db: Session = Depends(get_db)):
    conf = db.query(PendingConfirmation).filter(PendingConfirmation.id == conf_id).first()
    if not conf or conf.status != "pending":
        raise HTTPException(status_code=404, detail="Confirmation not found or already handled")

    draft_data = json.loads(conf.task_draft_json)
    user = db.query(User).filter_by(id=conf.user_id).first()

    due_dt = None
    if draft_data.get("due_datetime"):
        try:
            due_dt = datetime.fromisoformat(draft_data["due_datetime"]).replace(tzinfo=None)
        except Exception:
            pass

    task = TaskModel(
        id=str(uuid.uuid4()),
        user_id=user.id,
        title=draft_data.get("title", "Confirmed Deadline"),
        description=draft_data.get("description", ""),
        type=draft_data.get("type", "deadline"),
        due_at=due_dt,
        all_day=draft_data.get("all_day", False),
        timezone=draft_data.get("timezone", user.timezone),
        status="open",
        priority="high" if draft_data.get("type") == "exam" else "medium",
        confidence=1.0,
        assigned_to="me",
        source_quote=draft_data.get("source_quote", ""),
        source_channel="Confirmed Review",
        version=1
    )
    db.add(task)
    conf.status = "accepted"

    # Add to calendar
    sync_task_to_calendar(db, user, task)

    # Schedule reminders
    schedule_reminders_for_task(db, task, user)

    return {"status": "accepted", "task_id": task.id, "title": task.title}

@router.post("/confirmations/{conf_id}/reject")
def reject_confirmation(conf_id: str, db: Session = Depends(get_db)):
    conf = db.query(PendingConfirmation).filter(PendingConfirmation.id == conf_id).first()
    if not conf:
        raise HTTPException(status_code=404, detail="Confirmation not found")
    conf.status = "rejected"
    db.commit()
    return {"status": "rejected", "id": conf_id}

# ----------------- Universal Ingest / Share Endpoint (Section 5.3 & 15) -----------------

@router.post("/ingest")
async def universal_ingest(payload: Dict[str, Any], request: Request, db: Session = Depends(get_db)):
    """Universal share-to-app / forwarding ingestion endpoint (PDF Section 15 & 5.3)."""
    user = resolve_user(request, db)

    # Build UnifiedMessage
    from app.pipeline.normalize import normalize_raw_event
    unified_msg = normalize_raw_event(
        source="ingest",
        raw_payload=payload,
        user_id=user.id,
        connector_id="ingest-universal"
    )

    # Save minimal message record
    msg_record = MessageModel(
        id=unified_msg.id,
        connector_id=unified_msg.connector_id,
        channel_id=unified_msg.channel.id,
        channel_name=unified_msg.channel.name,
        sender=unified_msg.sender.name,
        text_hash=unified_msg.raw_hash,
        raw_ref=unified_msg.text,
        status="pending"
    )
    db.add(msg_record)
    db.commit()

    # Pre-filter
    pass_filter, filter_reason = should_process_message(unified_msg)
    if not pass_filter:
        msg_record.status = "filtered_out"
        db.commit()
        return {
            "status": "filtered_out",
            "reason": filter_reason,
            "message_id": unified_msg.id
        }

    # Context builder
    context_data = build_extraction_context(db, unified_msg, user_tz_str=user.timezone)

    # AI Extraction
    items = extractor.extract_deadlines(db, unified_msg, context_data)

    decisions = []
    for item in items:
        decision = decision_engine.process_item(db, item, unified_msg, user)
        if decision.action in ("auto_add", "update_existing") and decision.target_task_id:
            task = db.query(TaskModel).filter_by(id=decision.target_task_id).first()
            if task:
                sync_task_to_calendar(db, user, task)
                schedule_reminders_for_task(db, task, user)

        elif decision.action == "cancel_existing" and decision.target_task_id:
            task = db.query(TaskModel).filter_by(id=decision.target_task_id).first()
            if task and task.calendar_event_id:
                get_user_gcal_provider(db, user).delete_event(task.calendar_event_id)
            db.commit()

        decisions.append({
            "action": decision.action,
            "reason": decision.reason,
            "item": item.model_dump(),
            "target_task_id": decision.target_task_id,
            "conflict_detected": decision.conflict_detected,
            "conflict_details": decision.conflict_details
        })

    msg_record.status = "processed"
    db.commit()

    return {
        "status": "processed",
        "message_id": unified_msg.id,
        "items_found": len(items),
        "decisions": decisions
    }

@router.post("/ingest/file")
async def ingest_file_upload(request: Request, file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Upload PDF, ICS, TXT, or CSV file for direct deadline extraction (PDF Section 8.1)."""
    from app.pipeline.files import extract_text_from_file
    from app.models.schemas import AttachmentSchema
    from app.pipeline.normalize import normalize_raw_event

    user = resolve_user(request, db)

    content = await file.read()
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File exceeds 10MB limit")

    extracted_text, direct_ics = extract_text_from_file(file.filename or "upload.txt", content)

    # If ICS file parsed directly, bypass LLM (PDF Section 8.1)
    if direct_ics:
        item = ExtractedItem(**direct_ics)
        unified_msg = normalize_raw_event("ingest", {"text": extracted_text, "channel_name": f"File: {file.filename}"}, user_id=user.id)
        dec = decision_engine.process_item(db, item, unified_msg, user)
        if dec.action == "auto_add" and dec.target_task_id:
            t = db.query(TaskModel).filter_by(id=dec.target_task_id).first()
            if t:
                sync_task_to_calendar(db, user, t)
                schedule_reminders_for_task(db, t, user)
        return {"status": "processed_ics_direct", "filename": file.filename, "decision": dec.action, "title": item.title}

    # Otherwise pass extracted text through standard AI extraction pipeline
    unified_msg = normalize_raw_event(
        source="ingest",
        raw_payload={
            "text": extracted_text[:4000],
            "channel_name": f"File: {file.filename}",
            "attachments": [{"type": "file", "name": file.filename or "upload", "extracted_text": extracted_text[:4000]}]
        },
        user_id=user.id
    )
    context_data = build_extraction_context(db, unified_msg, user_tz_str=user.timezone)
    items = extractor.extract_deadlines(db, unified_msg, context_data)
    decisions = []
    for item in items:
        dec = decision_engine.process_item(db, item, unified_msg, user)
        if dec.action in ("auto_add", "update_existing") and dec.target_task_id:
            t = db.query(TaskModel).filter_by(id=dec.target_task_id).first()
            if t:
                sync_task_to_calendar(db, user, t)
                schedule_reminders_for_task(db, t, user)
        decisions.append({"action": dec.action, "title": item.title, "due_at": item.due_datetime})

    return {"status": "processed_file", "filename": file.filename, "items_found": len(items), "decisions": decisions}

@router.get("/queue/status")
def get_queue_status(db: Session = Depends(get_db)):
    """Inspect durable queue & dead-letter queue metrics (PDF Section 7 & 18.3)."""
    return {
        "pending": db.query(JobQueue).filter_by(status="pending").count(),
        "processing": db.query(JobQueue).filter_by(status="processing").count(),
        "completed": db.query(JobQueue).filter_by(status="completed").count(),
        "dead_letter": db.query(JobQueue).filter_by(status="dead_letter").count()
    }

# ----------------- Pipeline Simulator (Interactive Inspection) -----------------

@router.post("/pipeline/simulate")
def simulate_pipeline(payload: Dict[str, Any], request: Request, db: Session = Depends(get_db)):
    """
    Real-time simulator: step through Normalizer -> Filter -> Context -> AI Extractor -> Decision Engine.
    Allows testing any raw message and inspecting decisions live.
    """
    user = resolve_user(request, db)
    source = payload.get("source", "telegram")
    text = payload.get("text", "")
    sender = payload.get("sender", "Classmate")
    channel = payload.get("channel", "Study Group")

    # 1. Normalize
    from app.pipeline.normalize import normalize_raw_event
    unified_msg = normalize_raw_event(
        source=source,
        raw_payload={
            "text": text,
            "sender": sender,
            "chat_name": channel,
            "channel_name": channel
        },
        user_id=user.id,
        connector_id=f"{source}-sim"
    )

    # 2. Filter
    pass_filter, filter_reason = should_process_message(unified_msg)

    # 3. Context
    context_data = build_extraction_context(db, unified_msg, user_tz_str=user.timezone)

    # 4. Extraction
    items = []
    if pass_filter:
        items = extractor.extract_deadlines(db, unified_msg, context_data)

    # 5. Decisions
    decisions = []
    for item in items:
        dec = decision_engine.process_item(db, item, unified_msg, user)
        decisions.append({
            "action": dec.action,
            "reason": dec.reason,
            "item": item.model_dump(),
            "conflict": dec.conflict_detected,
            "conflict_details": dec.conflict_details
        })

    return {
        "unified_message": unified_msg.model_dump(),
        "filter": {"passed": pass_filter, "reason": filter_reason},
        "context_summary": {
            "now": context_data["now_iso"],
            "weekday": context_data["weekday"],
            "open_tasks_count": len(context_data["open_tasks"])
        },
        "extracted_items": [i.model_dump() for i in items],
        "decisions": decisions
    }

# ----------------- Calendar ICS Subscription Feed & Google Calendar OAuth2 (Section 11) -----------------

@router.get("/calendar/feed.ics")
def export_ics_calendar(request: Request, db: Session = Depends(get_db)):
    """Live iCalendar feed for Google Calendar, Apple Calendar, and Outlook."""
    user = resolve_user(request, db)
    tasks = db.query(TaskModel).filter(TaskModel.user_id == user.id, TaskModel.status == "open").all()
    ics_content = ics_provider.generate_calendar_feed(tasks)
    return Response(content=ics_content, media_type="text/calendar")

@router.get("/calendar/status")
def get_calendar_status(request: Request, db: Session = Depends(get_db)):
    """Check whether real Google Calendar OAuth2 is configured and working."""
    user = resolve_user(request, db)
    provider = get_user_gcal_provider(db, user)
    if not provider.is_configured():
        return {
            "provider": "local_ics",
            "google_connected": False,
            "notifications_enabled": False,
            "detail": "Using local .ics feed (Google OAuth not configured yet)"
        }
    res = provider.test_connection()
    ok = bool(res.get("ok"))
    return {
        "provider": "google" if ok else "local_ics",
        "google_connected": ok,
        "notifications_enabled": ok,
        "notification_rules": ["Email: 1 day before", "Popup: 3h, 30m, 10m before", "Telegram: live upcoming sync"],
        **res
    }

@router.post("/calendar/google/configure")
def configure_google_calendar(payload: Dict[str, Any], request: Request, db: Session = Depends(get_db)):
    """Save, verify, and encrypt Google Calendar OAuth2 credentials in the database."""
    from app.core.config import settings
    user = resolve_user(request, db)
    client_id = (payload.get("client_id") or settings.GOOGLE_CLIENT_ID or "").strip()
    client_secret = (payload.get("client_secret") or settings.GOOGLE_CLIENT_SECRET or "").strip()
    refresh_token = (payload.get("refresh_token") or "").strip()
    calendar_id = (payload.get("calendar_id") or "primary").strip() or "primary"
    if not (client_id and client_secret and refresh_token):
        raise HTTPException(status_code=400, detail="client_id, client_secret, and refresh_token are all required.")

    test_provider = GoogleCalendarProvider(
        client_id=client_id, client_secret=client_secret, refresh_token=refresh_token, calendar_id=calendar_id
    )
    res = test_provider.test_connection()
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=f"Google Calendar verification failed: {res.get('error')}")

    creds_json = json.dumps({
        "client_id": client_id,
        "client_secret": client_secret,
        "refresh_token": refresh_token,
        "calendar_id": calendar_id,
    })
    conn = db.query(ConnectorModel).filter_by(user_id=user.id, type="google_calendar").first()
    if not conn:
        conn = ConnectorModel(
            id=str(uuid.uuid4()),
            user_id=user.id,
            type="google_calendar",
            name="Google Calendar",
            status="active",
            encrypted_tokens=encrypt_token(creds_json),
            scopes="calendar.events,calendar.readonly",
        )
        db.add(conn)
    else:
        conn.encrypted_tokens = encrypt_token(creds_json)
        conn.status = "active"
        conn.last_health_at = datetime.utcnow()
    db.commit()

    settings.GOOGLE_CLIENT_ID = client_id
    settings.GOOGLE_CLIENT_SECRET = client_secret
    settings.GOOGLE_REFRESH_TOKEN = refresh_token
    gcal_provider.client_id = client_id
    gcal_provider.client_secret = client_secret
    gcal_provider.refresh_token = refresh_token
    return {"status": "connected", **res}

def _public_origin(request: Request) -> str:
    """Resolve external origin (respecting reverse-proxy X-Forwarded-Proto HTTPS on Render)."""
    origin = str(request.base_url).rstrip("/")
    fwd_proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip().lower()
    if fwd_proto == "https" and origin.startswith("http://"):
        origin = "https://" + origin[len("http://"):]
    elif origin.startswith("http://") and "onrender.com" in origin:
        origin = "https://" + origin[len("http://"):]
    return origin


@router.post("/calendar/google/oauth/start")
def start_google_calendar_oauth(payload: Dict[str, Any], request: Request, db: Session = Depends(get_db)):
    """Start interactive Google OAuth2 authorization flow from the web dashboard."""
    from app.core.config import settings
    user = resolve_user(request, db)
    client_id = (payload.get("client_id") or settings.GOOGLE_CLIENT_ID or "").strip()
    client_secret = (payload.get("client_secret") or settings.GOOGLE_CLIENT_SECRET or "").strip()
    if not (client_id and client_secret):
        raise HTTPException(
            status_code=400,
            detail="Please provide your Google OAuth Client ID and Client Secret first."
        )

    origin = _public_origin(request)
    redirect_uri = f"{origin}/v1/calendar/google/oauth/callback"

    pending_json = json.dumps({
        "client_id": client_id,
        "client_secret": client_secret,
        "redirect_uri": redirect_uri,
        "calendar_id": "primary",
    })
    conn = db.query(ConnectorModel).filter_by(user_id=user.id, type="google_calendar").first()
    if not conn:
        conn = ConnectorModel(
            id=str(uuid.uuid4()),
            user_id=user.id,
            type="google_calendar",
            name="Google Calendar",
            status="pending_oauth",
            encrypted_tokens=encrypt_token(pending_json),
            scopes="calendar.events,calendar.readonly",
        )
        db.add(conn)
    else:
        conn.encrypted_tokens = encrypt_token(pending_json)
        if conn.status != "active":
            conn.status = "pending_oauth"
    db.commit()

    params = urlencode({
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly",
        "access_type": "offline",
        "prompt": "consent",
        "state": user.id,
    })
    auth_url = f"https://accounts.google.com/o/oauth2/v2/auth?{params}"
    return {"auth_url": auth_url, "redirect_uri": redirect_uri}

@router.get("/calendar/google/oauth/callback")
def google_calendar_oauth_callback(
    request: Request,
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Handle Google OAuth2 callback, exchange code for refresh_token, and redirect to dashboard."""
    if error:
        return RedirectResponse(url=f"/?gcal_error={error}")
    if not code:
        return RedirectResponse(url="/?gcal_error=missing_code")

    user_id = state or "default-user"
    conn = db.query(ConnectorModel).filter_by(user_id=user_id, type="google_calendar").first()
    if not conn or not conn.encrypted_tokens:
        return RedirectResponse(url="/?gcal_error=oauth_session_not_found")

    try:
        saved = json.loads(decrypt_token(conn.encrypted_tokens) or "{}")
        client_id = saved.get("client_id", "")
        client_secret = saved.get("client_secret", "")
        redirect_uri = saved.get("redirect_uri") or f"{_public_origin(request)}/v1/calendar/google/oauth/callback"
        tok_data = exchange_google_oauth_code(client_id, client_secret, code, redirect_uri)
        refresh_token = tok_data.get("refresh_token") or saved.get("refresh_token", "")
        if not refresh_token:
            return RedirectResponse(url="/?gcal_error=no_refresh_token_returned")

        saved["refresh_token"] = refresh_token
        conn.encrypted_tokens = encrypt_token(json.dumps(saved))
        conn.status = "active"
        conn.last_health_at = datetime.utcnow()
        db.commit()
        return RedirectResponse(url="/?gcal=connected")
    except Exception as e:
        return RedirectResponse(url=f"/?gcal_error={str(e)[:80]}")

@router.post("/calendar/google/sync-all")
def sync_all_tasks_to_google(request: Request, db: Session = Depends(get_db)):
    """Push all open tasks to connected Google Calendar with email & popup notifications."""
    user = resolve_user(request, db)
    provider = get_user_gcal_provider(db, user)
    if not provider.is_configured():
        raise HTTPException(status_code=400, detail="Google Calendar is not connected yet.")

    tasks = db.query(TaskModel).filter(TaskModel.user_id == user.id, TaskModel.status == "open").all()
    synced = 0
    for t in tasks:
        if sync_task_to_calendar(db, user, t) == "google":
            synced += 1
    return {"status": "synced", "synced_count": synced, "total_open": len(tasks)}

@router.get("/calendar/google/events")
def list_google_calendar_events(request: Request, db: Session = Depends(get_db)):
    """Fetch upcoming events directly from Google Calendar."""
    user = resolve_user(request, db)
    provider = get_user_gcal_provider(db, user)
    if not provider.is_configured():
        return {"connected": False, "events": []}
    events = provider.list_upcoming_events(hours_ahead=72, max_results=15)
    return {
        "connected": True,
        "events": [
            {
                "id": ev.get("id"),
                "summary": ev.get("summary", "Untitled"),
                "start": ev.get("start", {}).get("dateTime") or ev.get("start", {}).get("date"),
                "end": ev.get("end", {}).get("dateTime") or ev.get("end", {}).get("date"),
                "htmlLink": ev.get("htmlLink"),
                "reminders": ev.get("reminders", {}),
            }
            for ev in events
        ]
    }

@router.delete("/calendar/google/disconnect")
def disconnect_google_calendar(request: Request, db: Session = Depends(get_db)):
    user = resolve_user(request, db)
    conn = db.query(ConnectorModel).filter_by(user_id=user.id, type="google_calendar").first()
    if conn:
        db.delete(conn)
        db.commit()
    return {"status": "disconnected"}


# ----------------- Faculty-to-Student Communications -----------------

@router.get("/faculty/students")
def list_registered_students(request: Request, db: Session = Depends(get_db)):
    """List students available for targeted faculty communications."""
    user = resolve_user(request, db, strict=True)
    if (user.role or "student") != "faculty":
        raise HTTPException(status_code=403, detail="Only faculty accounts can list students.")
    students = db.query(User).filter(User.role == "student").all()
    return [
        {
            "id": s.id,
            "full_name": s.full_name or s.email.split("@")[0],
            "email": s.email,
            "telegram_linked": bool(s.telegram_chat_id),
        }
        for s in students
    ]

@router.post("/faculty/announce")
def publish_faculty_announcement(payload: Dict[str, Any], request: Request, db: Session = Depends(get_db)):
    """
    Faculty sends an announcement or deadline directly to students.
    Creates student tasks, syncs Google Calendar (with notifications), schedules Telegram reminders,
    and pushes an immediate Telegram notice.
    """
    from zoneinfo import ZoneInfo
    from app.core.config import settings
    from app.pipeline.normalize import normalize_raw_event
    from app.reminders.notifiers import TelegramNotifier

    user = resolve_user(request, db, strict=True)
    if (user.role or "student") != "faculty":
        raise HTTPException(status_code=403, detail="Only faculty accounts can publish student announcements.")

    title = (payload.get("title") or "").strip()
    message = (payload.get("message") or "").strip()
    course_code = (payload.get("course_code") or "General").strip() or "General"
    target_email = (payload.get("target_student_email") or "all").strip().lower()
    priority = (payload.get("priority") or "high").strip().lower()
    due_raw = payload.get("due_at")

    if not title or not message:
        raise HTTPException(status_code=400, detail="Title and message are required.")

    explicit_due: Optional[datetime] = None
    if due_raw:
        try:
            parsed = datetime.fromisoformat(str(due_raw).replace("Z", "+00:00"))
            if parsed.tzinfo is not None:
                explicit_due = parsed.astimezone(ZoneInfo(user.timezone or "Asia/Kolkata")).replace(tzinfo=None)
            else:
                explicit_due = parsed
        except Exception:
            explicit_due = None

    ann = FacultyAnnouncement(
        id=str(uuid.uuid4()),
        faculty_id=user.id,
        faculty_name=user.full_name or user.email.split("@")[0],
        faculty_email=user.email,
        course_code=course_code,
        title=title,
        message=message,
        target_student_email="all" if target_email in ("", "all") else target_email,
        due_at=explicit_due,
        priority=priority if priority in ("high", "medium", "low") else "high",
    )
    db.add(ann)
    db.commit()

    # Identify target students
    q = db.query(User).filter(User.role == "student")
    if target_email and target_email != "all":
        q = q.filter(User.email.ilike(target_email))
    students = q.all()

    tasks_created = 0
    students_notified = 0
    notifier = TelegramNotifier()

    # If no explicit due_at given, check if message text contains a deadline via extractor
    detected_due: Optional[datetime] = explicit_due
    if detected_due is None:
        try:
            u_msg = normalize_raw_event(
                "ingest",
                {"text": f"{title}. {message}", "sender": ann.faculty_name, "channel_name": course_code},
                user_id=user.id,
            )
            ctx = build_extraction_context(db, u_msg, user_tz_str=user.timezone)
            items = extractor.extract_deadlines(db, u_msg, ctx)
            for it in items:
                if it.due_datetime:
                    dt = datetime.fromisoformat(it.due_datetime)
                    detected_due = dt.replace(tzinfo=None) if dt.tzinfo is None else dt.astimezone(ZoneInfo(user.timezone or "Asia/Kolkata")).replace(tzinfo=None)
                    break
        except Exception:
            pass

    if detected_due and not ann.due_at:
        ann.due_at = detected_due

    for student in students:
        students_notified += 1
        student_tz = ZoneInfo(student.timezone or "Asia/Kolkata")
        now_student = datetime.now(student_tz).replace(tzinfo=None)

        task_created_for_student = None
        if detected_due and detected_due >= now_student:
            task = TaskModel(
                id=str(uuid.uuid4()),
                user_id=student.id,
                title=f"[{course_code}] {title}",
                description=message,
                type="deadline",
                due_at=detected_due,
                all_day=False,
                timezone=student.timezone or "Asia/Kolkata",
                status="open",
                priority=ann.priority,
                confidence=1.0,
                assigned_to="me",
                source_channel=f"Faculty: {ann.faculty_name} ({course_code})",
                source_quote=message[:250],
            )
            db.add(task)
            db.commit()
            sync_task_to_calendar(db, student, task)
            schedule_reminders_for_task(db, task, student)
            tasks_created += 1
            task_created_for_student = task

        # Notify student on Telegram if linked (or fallback default-user chat_id for primary student)
        tg_conn = db.query(ConnectorModel).filter_by(user_id=student.id, type="telegram", status="active").first()
        if not tg_conn:
            tg_conn = db.query(ConnectorModel).filter_by(user_id="default-user", type="telegram", status="active").first()
        tg_token = decrypt_token(tg_conn.encrypted_tokens) if (tg_conn and tg_conn.encrypted_tokens) else settings.TELEGRAM_BOT_TOKEN
        tg_chat_id = student.telegram_chat_id or (settings.TELEGRAM_CHAT_ID if student.id == "default-user" else "")

        if tg_token and tg_chat_id:
            due_line = f"\n📅 Due: `{detected_due.strftime('%a, %d %b %Y %I:%M %p')}`" if detected_due else ""
            cal_line = f"\n🗓 Synced to: `{task_created_for_student.calendar_provider}`" if task_created_for_student else ""
            notifier.send_text(
                f"📢 *Faculty Notice ({course_code})*\n_From: {ann.faculty_name}_\n\n📝 *{title}*\n{message}{due_line}{cal_line}",
                chat_id=tg_chat_id,
                bot_token=tg_token,
            )

    ann.tasks_created = tasks_created
    ann.students_notified = students_notified
    db.add(AuditLog(
        id=str(uuid.uuid4()),
        user_id=user.id,
        event="faculty_announcement_sent",
        details_json=json.dumps({
            "announcement_id": ann.id,
            "course_code": course_code,
            "title": title,
            "students_notified": students_notified,
            "tasks_created": tasks_created,
        })
    ))
    db.commit()

    return {
        "status": "sent",
        "announcement_id": ann.id,
        "students_notified": students_notified,
        "tasks_created": tasks_created,
        "due_at": ann.due_at.isoformat() if ann.due_at else None,
    }

@router.get("/announcements")
def list_announcements(request: Request, db: Session = Depends(get_db)):
    """List faculty announcements visible to the current student or sent by the faculty."""
    user = resolve_user(request, db)
    query = db.query(FacultyAnnouncement)
    if (user.role or "student") != "faculty":
        query = query.filter(
            (FacultyAnnouncement.target_student_email == None)
            | (FacultyAnnouncement.target_student_email == "")
            | (FacultyAnnouncement.target_student_email == "all")
            | (FacultyAnnouncement.target_student_email == user.email)
        )
    rows = query.order_by(FacultyAnnouncement.created_at.desc()).limit(50).all()
    return [
        {
            "id": a.id,
            "faculty_name": a.faculty_name,
            "faculty_email": a.faculty_email,
            "course_code": a.course_code,
            "title": a.title,
            "message": a.message,
            "target_student_email": a.target_student_email or "all",
            "due_at": a.due_at.isoformat() if a.due_at else None,
            "priority": a.priority,
            "tasks_created": a.tasks_created,
            "students_notified": a.students_notified,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in rows
    ]

# ----------------- Settings (Section 15) -----------------

@router.get("/settings")
def get_settings(request: Request, db: Session = Depends(get_db)):
    user = resolve_user(request, db)
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name or "Rupesh",
        "role": user.role or "student",
        "timezone": user.timezone,
        "locale": user.locale,
        "mode": user.mode,
        "quiet_hours_start": user.quiet_hours_start,
        "quiet_hours_end": user.quiet_hours_end
    }

@router.put("/settings")
def update_settings(payload: SettingsUpdate, request: Request, db: Session = Depends(get_db)):
    user = resolve_user(request, db)
    if payload.timezone is not None:
        user.timezone = payload.timezone
    if payload.locale is not None:
        user.locale = payload.locale
    if payload.mode is not None:
        user.mode = payload.mode
    if payload.quiet_hours_start is not None:
        user.quiet_hours_start = payload.quiet_hours_start
    if payload.quiet_hours_end is not None:
        user.quiet_hours_end = payload.quiet_hours_end

    db.commit()
    return {"status": "updated", "mode": user.mode, "timezone": user.timezone}

# ----------------- Audit Logs & Privacy Deletion (Section 15 & 17.2) -----------------

@router.get("/audit-logs")
def get_audit_logs(request: Request, limit: int = 50, db: Session = Depends(get_db)):
    user = resolve_user(request, db)
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.user_id == user.id)
        .order_by(AuditLog.ts.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": l.id,
            "event": l.event,
            "details": json.loads(l.details_json) if l.details_json else {},
            "timestamp": l.ts.isoformat() if l.ts else None
        }
        for l in logs
    ]

@router.delete("/me/data")
def delete_all_user_data(request: Request, db: Session = Depends(get_db)):
    """Full data erasure endpoint (PDF Section 15 & 17.2 Privacy by Design)."""
    user = resolve_user(request, db)
    if user:
        db.query(TaskModel).filter(TaskModel.user_id == user.id).delete()
        db.query(PendingConfirmation).filter(PendingConfirmation.user_id == user.id).delete()
        db.query(ConnectorModel).filter(ConnectorModel.user_id == user.id).delete()
        db.query(AuditLog).filter(AuditLog.user_id == user.id).delete()
        db.query(MessageModel).delete()
        db.commit()
    return {"status": "all_user_data_erased"}
