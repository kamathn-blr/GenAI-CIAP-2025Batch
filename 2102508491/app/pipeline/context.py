import re
from typing import List, Dict, Any, Optional
from datetime import datetime
from zoneinfo import ZoneInfo
from sqlalchemy.orm import Session
from app.models.entities import TaskModel, MessageModel
from app.models.schemas import UnifiedMessage

# PII redaction patterns: strip unnecessary phone numbers or email addresses
PHONE_REGEX = re.compile(r"\b(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b")
CREDIT_CARD_REGEX = re.compile(r"\b(?:\d{4}[-\s]?){3}\d{4}\b")

def redact_sensitive_pii(text: str) -> str:
    """Strip personal data that is not needed (phone numbers, card numbers) before LLM (PDF Section 8.3)."""
    text = PHONE_REGEX.sub("[REDACTED_PHONE]", text)
    text = CREDIT_CARD_REGEX.sub("[REDACTED_CARD]", text)
    return text

def build_extraction_context(
    db: Session,
    msg: UnifiedMessage,
    user_tz_str: str = "Asia/Kolkata",
    max_history: int = 5
) -> Dict[str, Any]:
    """
    Build rich context for the AI extraction model (PDF Section 8.3):
    - Current datetime, weekday, user timezone
    - Last 5-10 messages of the same channel/thread
    - User's open tasks from the same channel/user (so the model can match updates and cancellations)
    """
    try:
        tz = ZoneInfo(user_tz_str)
    except Exception:
        tz = ZoneInfo("UTC")

    now = datetime.now(tz)
    weekday_name = now.strftime("%A")

    # 1. Fetch recent messages in the same channel
    context_msgs: List[str] = []
    if msg.channel and msg.channel.id:
        recent_records = (
            db.query(MessageModel)
            .filter(MessageModel.channel_id == msg.channel.id)
            .order_by(MessageModel.ts.desc())
            .limit(max_history)
            .all()
        )
        for r in reversed(recent_records):
            if r.external_id != msg.id:
                sender_str = r.sender or "Unknown"
                snippet = redact_sensitive_pii(r.raw_ref or "")
                context_msgs.append(f"{sender_str}: {snippet}")

    # 2. Fetch user's open tasks (to allow LLM to match updates/cancellations)
    open_tasks_query = (
        db.query(TaskModel)
        .filter(TaskModel.user_id == msg.user_id, TaskModel.status == "open")
        .order_by(TaskModel.due_at.asc())
        .limit(10)
        .all()
    )
    open_tasks = [
        {
            "id": t.id,
            "title": t.title,
            "due_at": t.due_at.isoformat() if t.due_at else None,
            "type": t.type,
            "source_channel": t.source_channel
        }
        for t in open_tasks_query
    ]

    # Combine extracted text from attachments
    attachment_texts = []
    for att in msg.attachments:
        if att.extracted_text:
            attachment_texts.append(f"[{att.name}]: {att.extracted_text[:1000]}")

    file_text_combined = "\n".join(attachment_texts) if attachment_texts else "None"

    return {
        "now_iso": now.isoformat(),
        "weekday": weekday_name,
        "tz": user_tz_str,
        "context_str": "\n".join(context_msgs) if context_msgs else "None",
        "open_tasks": open_tasks,
        "clean_target_text": redact_sensitive_pii(msg.text or ""),
        "file_text": file_text_combined
    }
