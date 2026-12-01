from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from typing import List, Optional
from sqlalchemy.orm import Session

from app.core.logging import logger
from app.core.security import decrypt_token
from app.core.config import settings
from app.models.entities import ReminderModel, TaskModel, User, ConnectorModel
from app.reminders.notifiers import TelegramNotifier, EmailNotifier, InAppNotifier

class ReminderScheduler:
    """
    Background reminder scheduler (PDF Section 12.1 & 18.1).
    Polls reminders table, dispatches notifications through configured channels, handles retries.
    """
    def __init__(self):
        self.telegram = TelegramNotifier()
        self.email = EmailNotifier()
        self.in_app = InAppNotifier()
        self._notified_gcal_events: set[str] = set()

    def _get_telegram_creds(self, db: Session, user: User) -> tuple[str, str]:
        conn = db.query(ConnectorModel).filter_by(user_id=user.id, type="telegram", status="active").first()
        if not conn:
            conn = db.query(ConnectorModel).filter_by(type="telegram", status="active").first()
        token = decrypt_token(conn.encrypted_tokens) if (conn and conn.encrypted_tokens) else settings.TELEGRAM_BOT_TOKEN
        chat_id = user.telegram_chat_id or (settings.TELEGRAM_CHAT_ID if user.id == "default-user" else "")
        return token, chat_id

    def _user_now(self, tz_name: Optional[str]) -> datetime:
        try:
            return datetime.now(ZoneInfo(tz_name or "Asia/Kolkata")).replace(tzinfo=None)
        except Exception:
            return datetime.now()

    def poll_and_dispatch_due_reminders(self, db: Session) -> int:
        """
        Polls for pending reminders where fire_at <= user local now, delivers them, and marks them as sent.
        """
        pending_reminders = (
            db.query(ReminderModel)
            .filter(ReminderModel.status == "pending")
            .limit(100)
            .all()
        )

        dispatched_count = 0
        for rem in pending_reminders:
            task = db.query(TaskModel).filter(TaskModel.id == rem.task_id).first()
            if not task or task.status != "open":
                rem.status = "acked"
                continue

            user = db.query(User).filter_by(id=task.user_id).first()
            now = self._user_now(user.timezone if user else task.timezone)
            if rem.fire_at > now:
                continue

            is_overdue = bool(task.due_at and (task.due_at < now))

            success = False
            if rem.channel == "telegram" and user:
                bot_token, chat_id = self._get_telegram_creds(db, user)
                success = self.telegram.send_reminder(
                    task, is_overdue=is_overdue, bot_token=bot_token, chat_id=chat_id
                )
            elif rem.channel == "email" and user:
                success = self.email.send_reminder(task, is_overdue=is_overdue, user_email=user.email)
            else:
                success = self.in_app.send_reminder(task, is_overdue=is_overdue)

            if success:
                rem.status = "sent"
                rem.attempt += 1
                dispatched_count += 1
            else:
                rem.attempt += 1
                if rem.attempt >= 3:
                    rem.status = "error"

        # Always commit — acked/sent/error status changes must persist
        db.commit()
        if dispatched_count > 0:
            logger.info(f"Dispatched {dispatched_count} reminders")

        return dispatched_count

    def generate_daily_digest(self, db: Session, user: User) -> List[TaskModel]:
        """
        Morning digest: today's deadlines and next 3 days (PDF Section 12.4).
        """
        now = datetime.utcnow()
        horizon = now + timedelta(days=3)

        upcoming_tasks = (
            db.query(TaskModel)
            .filter(
                TaskModel.user_id == user.id,
                TaskModel.status == "open",
                TaskModel.due_at >= now,
                TaskModel.due_at <= horizon
            )
            .order_by(TaskModel.due_at.asc())
            .all()
        )

        bot_token, chat_id = self._get_telegram_creds(db, user)
        if bot_token and chat_id:
            self.telegram.send_digest(user.email, "Daily Deadline Digest", upcoming_tasks, bot_token=bot_token, chat_id=chat_id)
        self.email.send_digest(user.email, "Daily Deadline Digest", upcoming_tasks)
        return upcoming_tasks

    def poll_google_calendar_notifications(self, db: Session) -> int:
        """Poll connected Google Calendar accounts for upcoming events and push Telegram notifications."""
        from app.calendar.google import get_user_gcal_provider
        notified = 0
        users = db.query(User).all()
        for user in users:
            provider = get_user_gcal_provider(db, user)
            if not provider.is_configured():
                continue
            events = provider.list_upcoming_events(hours_ahead=2, max_results=10)
            if not events:
                continue
            bot_token, chat_id = self._get_telegram_creds(db, user)
            now_user = self._user_now(user.timezone)
            tz = ZoneInfo(user.timezone or "Asia/Kolkata")
            for ev in events:
                ev_id = ev.get("id")
                if not ev_id or ev_id in self._notified_gcal_events:
                    continue
                # Skip events managed by UDA itself if already covered by our ladder, unless starting within 15m
                start_info = ev.get("start", {})
                start_str = start_info.get("dateTime")
                if not start_str:
                    continue
                try:
                    start_dt = datetime.fromisoformat(start_str)
                    if start_dt.tzinfo is not None:
                        start_naive = start_dt.astimezone(tz).replace(tzinfo=None)
                    else:
                        start_naive = start_dt
                except Exception:
                    continue
                mins_until = (start_naive - now_user).total_seconds() / 60.0
                if 0 <= mins_until <= 30:
                    summary = ev.get("summary", "Calendar Event")
                    start_disp = start_naive.strftime("%I:%M %p")
                    if bot_token and chat_id:
                        ok = self.telegram.send_text(
                            f"🗓 *Google Calendar Notification*\n\n📌 *{summary}*\n⏰ Starts in `{int(mins_until)} min` (`{start_disp}`)\n🔗 Synced with Google Calendar",
                            chat_id=chat_id,
                            bot_token=bot_token
                        )
                        if ok:
                            self._notified_gcal_events.add(ev_id)
                            notified += 1
        return notified
