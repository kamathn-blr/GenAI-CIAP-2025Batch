import uuid
from datetime import datetime, timedelta
from typing import Optional
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.logging import logger
from app.core.security import decrypt_token
from app.models.entities import JobQueue, MessageModel, User, TaskModel, ConnectorModel, ReminderModel
from app.models.schemas import UnifiedMessage
from app.pipeline.filter import should_process_message
from app.pipeline.files import extract_text_from_file
from app.pipeline.context import build_extraction_context
from app.ai.extractor import AIExtractor
from app.decision.engine import DecisionEngine
from app.calendar.google import sync_task_to_calendar, get_user_gcal_provider
from app.reminders.ladder import schedule_reminders_for_task
from app.reminders.notifiers import TelegramNotifier
from app.connectors.telegram import TelegramConnector

extractor = AIExtractor()
decision_engine = DecisionEngine()
telegram_notifier = TelegramNotifier()
telegram_connector = TelegramConnector()


def _get_telegram_token(db: Session, user: User) -> str:
    conn = db.query(ConnectorModel).filter_by(user_id=user.id, type="telegram", status="active").first()
    if not conn:
        conn = db.query(ConnectorModel).filter_by(type="telegram", status="active").first()
    if conn and conn.encrypted_tokens:
        tok = decrypt_token(conn.encrypted_tokens)
        if tok:
            return tok
    return settings.TELEGRAM_BOT_TOKEN


def _send_telegram_feedback(db: Session, user: User, unified_msg: UnifiedMessage, action: str, task: Optional[TaskModel], item_title: str, due_str: Optional[str]):
    """Send live confirmation reply back to Telegram when a deadline is noted and added to calendar."""
    if unified_msg.source != "telegram":
        return
    token = _get_telegram_token(db, user)
    chat_id = unified_msg.channel.id if unified_msg.channel and unified_msg.channel.id else (user.telegram_chat_id or settings.TELEGRAM_CHAT_ID)
    if not token or not chat_id:
        return

    if action == "auto_add" and task:
        due_display = task.due_at.strftime("%a, %d %b %Y %I:%M %p") if task.due_at else "All-day / TBD"
        reply_markup = {
            "inline_keyboard": [[
                {"text": "✅ Mark Done", "callback_data": f"done:{task.id}"},
                {"text": "⏰ Snooze 2h", "callback_data": f"snooze:{task.id}:2"},
                {"text": "📅 Snooze 1d", "callback_data": f"snooze:{task.id}:24"}
            ]]
        }
        rem_summary = "3d, 1d, 3h, 30m"
        cal_label = "Google Calendar (Email & Popup)" if task.calendar_provider == "google" else task.calendar_provider
        msg = (
            f"📌 *Noted & Added to Calendar!*\n\n"
            f"📝 *{task.title}*\n"
            f"📅 Due: `{due_display}`\n"
            f"🗓 Calendar: `{cal_label}`\n"
            f"⏰ Reminders: `{rem_summary}`"
        )
        telegram_notifier.send_text(msg, chat_id=chat_id, bot_token=token, reply_markup=reply_markup)
    elif action == "update_existing" and task:
        due_display = task.due_at.strftime("%a, %d %b %Y %I:%M %p") if task.due_at else "TBD"
        telegram_notifier.send_text(
            f"🔄 *Updated Existing Deadline:*\n📌 *{task.title}*\n📅 New Due: `{due_display}`",
            chat_id=chat_id,
            bot_token=token
        )
    elif action == "cancel_existing" and task:
        telegram_notifier.send_text(
            f"🚫 *Cancelled Deadline:*\n📌 *{task.title}*",
            chat_id=chat_id,
            bot_token=token
        )
    elif action == "expired_skipped":
        telegram_notifier.send_text(
            f"⏭️ *Skipped (Deadline Already Passed):*\n\n📝 *{item_title}*\n📅 {due_str}\n_Not added to calendar._",
            chat_id=chat_id,
            bot_token=token
        )


def enqueue_message(db: Session, unified_msg: UnifiedMessage) -> Optional[JobQueue]:
    """Idempotently enqueue a UnifiedMessage for async worker processing (PDF Section 7)."""
    existing = (
        db.query(MessageModel)
        .filter(
            MessageModel.connector_id == unified_msg.connector_id,
            MessageModel.external_id == unified_msg.id
        )
        .first()
    )
    if existing:
        logger.info(f"[Queue] Duplicate external_id {unified_msg.id} ignored (idempotent)")
        return None

    msg_record = MessageModel(
        id=str(uuid.uuid4()),
        connector_id=unified_msg.connector_id,
        channel_id=unified_msg.channel.id,
        channel_name=unified_msg.channel.name,
        external_id=unified_msg.id,
        sender=unified_msg.sender.name,
        text_hash=unified_msg.raw_hash,
        raw_ref=unified_msg.text,
        status="pending"
    )
    db.add(msg_record)

    job = JobQueue(
        id=str(uuid.uuid4()),
        message_id=msg_record.id,
        user_id=unified_msg.user_id,
        payload_json=unified_msg.model_dump_json(),
        status="pending",
        attempts=0,
        max_attempts=settings.MAX_QUEUE_RETRIES,
        next_retry_at=datetime.utcnow()
    )
    db.add(job)
    db.commit()
    return job


def process_queued_jobs(db: Session, batch_size: int = 10) -> int:
    """Worker loop: pulls pending jobs, downloads Telegram attachments, runs AI extraction, calendar sync & replies."""
    now = datetime.utcnow()
    jobs = (
        db.query(JobQueue)
        .filter(
            JobQueue.status == "pending",
            JobQueue.next_retry_at <= now
        )
        .order_by(JobQueue.created_at.asc())
        .limit(batch_size)
        .all()
    )

    processed_count = 0
    for job in jobs:
        job.status = "processing"
        db.commit()

        try:
            unified_msg = UnifiedMessage.model_validate_json(job.payload_json)
            user = db.query(User).filter_by(id=job.user_id).first()
            if not user:
                raise ValueError(f"User {job.user_id} not found")

            msg_record = db.query(MessageModel).filter_by(id=job.message_id).first()

            # 0. Download & extract any Telegram attachments
            if unified_msg.source == "telegram" and unified_msg.attachments:
                bot_tok = _get_telegram_token(db, user)
                for att in unified_msg.attachments:
                    if att.ref and not att.extracted_text:
                        file_bytes = telegram_connector.fetch_attachment(att.ref, token=bot_tok)
                        if file_bytes:
                            extracted, _ = extract_text_from_file(att.name, file_bytes)
                            att.extracted_text = extracted

            # 1. Pre-filter
            pass_filter, filter_reason = should_process_message(unified_msg)
            if not pass_filter:
                if msg_record:
                    msg_record.status = "filtered_out"
                    msg_record.processed_at = datetime.utcnow()
                job.status = "completed"
                db.commit()
                processed_count += 1
                continue

            # 2. Context builder
            context_data = build_extraction_context(db, unified_msg, user_tz_str=user.timezone)

            # 3. AI Extraction
            items = extractor.extract_deadlines(db, unified_msg, context_data)

            # 4. Decision Engine + Calendar + Reminders + Telegram Confirmation Reply
            for item in items:
                dec = decision_engine.process_item(db, item, unified_msg, user)
                if dec.action in ("auto_add", "update_existing") and dec.target_task_id:
                    task = db.query(TaskModel).filter_by(id=dec.target_task_id).first()
                    if task:
                        sync_task_to_calendar(db, user, task)
                        schedule_reminders_for_task(db, task, user)
                        _send_telegram_feedback(db, user, unified_msg, dec.action, task, item.title, item.due_datetime)
                        # Imminent deadline (<= 30 min): fire an immediate Telegram alert right now
                        # instead of waiting for the 10s scheduler poll cycle
                        if task.due_at:
                            from zoneinfo import ZoneInfo
                            tz_name = (user.timezone if user and user.timezone else None) or task.timezone or "Asia/Kolkata"
                            try:
                                now_local = datetime.now(ZoneInfo(tz_name)).replace(tzinfo=None)
                            except Exception:
                                now_local = datetime.utcnow()
                            time_until_due = task.due_at - now_local
                            if timedelta(seconds=0) < time_until_due <= timedelta(minutes=30):
                                imm_token = _get_telegram_token(db, user)
                                imm_chat = unified_msg.channel.id if unified_msg.channel and unified_msg.channel.id else (user.telegram_chat_id or settings.TELEGRAM_CHAT_ID)
                                if imm_token and imm_chat:
                                    mins_left = int(time_until_due.total_seconds() // 60)
                                    due_disp = task.due_at.strftime("%I:%M %p")
                                    imm_markup = {
                                        "inline_keyboard": [[
                                            {"text": "✅ Mark Done", "callback_data": f"done:{task.id}"},
                                            {"text": "⏰ Snooze 2h", "callback_data": f"snooze:{task.id}:2"},
                                            {"text": "📅 Snooze 1d", "callback_data": f"snooze:{task.id}:24"}
                                        ]]
                                    }
                                    telegram_notifier.send_text(
                                        f"⚠️ *Due Soon — {mins_left} min left!*\n\n📝 *{task.title}*\n📅 Due: `{due_disp}`",
                                        chat_id=imm_chat, bot_token=imm_token, reply_markup=imm_markup
                                    )
                elif dec.action == "cancel_existing" and dec.target_task_id:
                    task = db.query(TaskModel).filter_by(id=dec.target_task_id).first()
                    if task:
                        if task.calendar_event_id:
                            get_user_gcal_provider(db, user).delete_event(task.calendar_event_id)
                        db.commit()
                        _send_telegram_feedback(db, user, unified_msg, dec.action, task, item.title, item.due_datetime)
                elif dec.action == "ignore" and "already passed" in dec.reason.lower():
                    _send_telegram_feedback(db, user, unified_msg, "expired_skipped", None, item.title, dec.reason)

            if msg_record:
                msg_record.status = "processed"
                msg_record.processed_at = datetime.utcnow()
                msg_record.raw_ref = None

            job.status = "completed"
            db.commit()
            processed_count += 1

        except Exception as exc:
            job.attempts += 1
            job.last_error = str(exc)
            if job.attempts >= job.max_attempts:
                job.status = "dead_letter"
                logger.error(f"[DLQ] Job {job.id} moved to dead-letter queue after {job.attempts} attempts: {exc}")
            else:
                backoff_sec = 5 * (job.attempts ** 2)
                job.status = "pending"
                job.next_retry_at = datetime.utcnow() + timedelta(seconds=backoff_sec)
                logger.warning(f"[Queue] Job {job.id} failed (attempt {job.attempts}), retrying in {backoff_sec}s: {exc}")
            db.commit()

    return processed_count
