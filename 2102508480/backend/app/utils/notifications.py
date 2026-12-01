from email.message import EmailMessage
import logging
import smtplib
from typing import Optional
import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.collaboration import Notification
from app.models.user import User

logger = logging.getLogger(__name__)


def _send_via_resend(to_email: str, subject: str, body_text: str, api_key: str, from_email: str) -> bool:
    try:
        resp = httpx.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "from": from_email,
                "to": [to_email],
                "subject": subject,
                "text": body_text,
            },
            timeout=10.0,
        )
        if 200 <= resp.status_code < 300:
            return True
        logger.warning("Resend delivery failed (%s) for %s: %s", resp.status_code, to_email, resp.text)
        return False
    except Exception as exc:
        logger.warning("Resend request error for %s: %s", to_email, exc)
        return False


def _send_via_smtp(to_email: str, subject: str, body_text: str, settings) -> bool:
    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_FROM_EMAIL
        msg["To"] = to_email
        msg.set_content(body_text)

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("Optional SMTP delivery failed for %s: %s", to_email, exc)
        return False


def send_optional_email(to_email: str, subject: str, body_text: str) -> bool:
    """Send email via Resend HTTPS API or SMTP when configured. Returns True iff actually sent."""
    settings = get_settings()
    if not settings.email_configured:
        return False

    if settings.resend_configured:
        if _send_via_resend(
            to_email,
            subject,
            body_text,
            settings.RESEND_API_KEY.strip(),
            settings.RESEND_FROM_EMAIL,
        ):
            return True

    if settings.smtp_configured:
        return _send_via_smtp(to_email, subject, body_text, settings)

    return False


def create_notification(
    db: Session,
    *,
    user_id: str,
    notif_type: str,
    title: str,
    message: str,
    link: Optional[str] = None,
    send_email: bool = False,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        type=notif_type,
        title=title,
        message=message,
        link=link,
    )
    db.add(notif)

    if send_email:
        user = db.query(User).filter(User.id == user_id).first()
        if user and user.notification_preferences.get("email"):
            send_optional_email(user.email, title, message)

    return notif
