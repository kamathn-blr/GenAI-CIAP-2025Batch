import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from abc import ABC, abstractmethod
from typing import Dict, Any, List, Optional
import httpx

from app.models.entities import TaskModel
from app.core.config import settings
from app.core.logging import logger


class BaseNotifier(ABC):
    @abstractmethod
    def send_reminder(self, task: TaskModel, is_overdue: bool = False, **kwargs) -> bool:
        pass

    @abstractmethod
    def send_digest(self, user_email: str, digest_title: str, tasks: List[TaskModel], **kwargs) -> bool:
        pass


class TelegramNotifier(BaseNotifier):
    """Telegram Bot Notifier with real Bot API sendMessage + inline action buttons (PDF Section 12.3 & 14.2)."""
    def __init__(self, bot_token: str = ""):
        self.bot_token = bot_token or settings.TELEGRAM_BOT_TOKEN

    def send_text(self, text: str, chat_id: Optional[str] = None, bot_token: Optional[str] = None, reply_markup: Optional[dict] = None) -> bool:
        tok = bot_token or self.bot_token
        cid = chat_id or settings.TELEGRAM_CHAT_ID
        if not tok or not cid:
            logger.info(f"[TelegramNotifier] (Dry-run, no token/chat_id) Message: {text[:120]}")
            return True

        url = f"https://api.telegram.org/bot{tok}/sendMessage"
        payload: Dict[str, Any] = {
            "chat_id": cid,
            "text": text,
            "parse_mode": "Markdown",
            "disable_web_page_preview": True
        }
        if reply_markup:
            payload["reply_markup"] = reply_markup

        try:
            with httpx.Client(timeout=10.0) as client:
                res = client.post(url, json=payload)
                if res.status_code == 200 and res.json().get("ok"):
                    logger.info(f"[TelegramNotifier] Sent real Telegram message to chat_id={cid}")
                    return True
                logger.warning(f"[TelegramNotifier] Telegram API error: {res.text}")
                return False
        except Exception as e:
            logger.error(f"[TelegramNotifier] Failed to send Telegram message: {e}")
            return False

    def send_reminder(self, task: TaskModel, is_overdue: bool = False, **kwargs) -> bool:
        bot_token = kwargs.get("bot_token") or self.bot_token
        chat_id = kwargs.get("chat_id") or settings.TELEGRAM_CHAT_ID

        prefix = "🚨 *OVERDUE NUDGE*" if is_overdue else "⏰ *DEADLINE REMINDER*"
        due_str = task.due_at.strftime("%a, %d %b %Y %I:%M %p") if task.due_at else "No date"
        short_id = task.id[:8]

        msg_text = (
            f"{prefix}\n\n"
            f"📌 *{task.title}*\n"
            f"📅 Due: `{due_str}`\n"
            f"📂 Source: {task.source_channel or 'Direct'}\n"
            f"💬 Quote: _{(task.source_quote or 'N/A')[:180]}_\n\n"
            f"Commands: `/done {short_id}` | `/snooze {short_id} 2h`"
        )

        reply_markup = {
            "inline_keyboard": [
                [
                    {"text": "✅ Mark Done", "callback_data": f"done:{task.id}"},
                    {"text": "⏰ Snooze 2h", "callback_data": f"snooze:{task.id}:2"},
                    {"text": "📅 Snooze 1d", "callback_data": f"snooze:{task.id}:24"}
                ]
            ]
        }

        return self.send_text(msg_text, chat_id=chat_id, bot_token=bot_token, reply_markup=reply_markup)

    def send_digest(self, user_email: str, digest_title: str, tasks: List[TaskModel], **kwargs) -> bool:
        bot_token = kwargs.get("bot_token") or self.bot_token
        chat_id = kwargs.get("chat_id") or settings.TELEGRAM_CHAT_ID
        if not tasks:
            return True

        lines = [f"📋 *{digest_title}*\n"]
        for idx, t in enumerate(tasks[:15], 1):
            due_str = t.due_at.strftime("%d %b %I:%M %p") if t.due_at else "TBD"
            lines.append(f"{idx}. *{t.title}* — `{due_str}` (`{t.id[:6]}`)")
        return self.send_text("\n".join(lines), chat_id=chat_id, bot_token=bot_token)


class EmailNotifier(BaseNotifier):
    """Email digest & notification service via SMTP (PDF Section 12.3 & 12.4)."""
    def _send_smtp(self, to_email: str, subject: str, html_body: str) -> bool:
        if not settings.SMTP_USER or not settings.SMTP_PASSWORD or not to_email:
            logger.info(f"[EmailNotifier] (Dry-run, no SMTP configured) Subject: {subject}")
            return True
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = settings.SMTP_USER
            msg["To"] = to_email
            msg.attach(MIMEText(html_body, "html"))

            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
                server.starttls()
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.sendmail(settings.SMTP_USER, to_email, msg.as_string())
            logger.info(f"[EmailNotifier] Sent real email '{subject}' to {to_email}")
            return True
        except Exception as e:
            logger.error(f"[EmailNotifier] SMTP error: {e}")
            return False

    def send_reminder(self, task: TaskModel, is_overdue: bool = False, **kwargs) -> bool:
        to_email = kwargs.get("user_email", "")
        prefix = "OVERDUE" if is_overdue else "Reminder"
        due_str = task.due_at.strftime("%a, %d %b %Y %I:%M %p") if task.due_at else "No date"
        html = f"""
        <h3>{prefix}: {task.title}</h3>
        <p><strong>Due:</strong> {due_str}</p>
        <p><strong>Quote:</strong> <em>{task.source_quote or 'N/A'}</em></p>
        """
        return self._send_smtp(to_email, f"[Deadline Agent] {prefix}: {task.title}", html)

    def send_digest(self, user_email: str, digest_title: str, tasks: List[TaskModel], **kwargs) -> bool:
        if not tasks:
            return True
        items_html = "".join(
            f"<li><b>{t.title}</b> — {t.due_at.strftime('%d %b %H:%M') if t.due_at else 'TBD'}</li>"
            for t in tasks
        )
        html = f"<h2>{digest_title}</h2><ul>{items_html}</ul>"
        return self._send_smtp(user_email, f"[Deadline Agent] {digest_title}", html)


class InAppNotifier(BaseNotifier):
    """Web Dashboard in-app notification center."""
    def __init__(self):
        self.notifications: List[Dict[str, Any]] = []

    def send_reminder(self, task: TaskModel, is_overdue: bool = False, **kwargs) -> bool:
        self.notifications.append({
            "task_id": task.id,
            "title": task.title,
            "is_overdue": is_overdue,
            "due_at": task.due_at.isoformat() if task.due_at else None,
            "channel": "in_app"
        })
        logger.info(f"[InAppNotifier] Created in-app notification for '{task.title}'")
        return True

    def send_digest(self, user_email: str, digest_title: str, tasks: List[TaskModel], **kwargs) -> bool:
        return True
