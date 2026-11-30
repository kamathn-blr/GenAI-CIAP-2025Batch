"""Outgoing email over plain SMTP (STARTTLS on 587, or implicit TLS on 465). Off until SMTP_* are set."""
from __future__ import annotations

import logging
import smtplib
import ssl
from email.message import EmailMessage

from app.config import get_settings

log = logging.getLogger("app.mailer")


def enabled() -> bool:
    s = get_settings()
    return bool(s.smtp_host and s.smtp_user and s.smtp_password)


def _deliver(to: str, subject: str, body: str) -> None:
    s = get_settings()
    msg = EmailMessage()
    msg["From"] = s.smtp_from or s.smtp_user
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    ctx = ssl.create_default_context()
    if s.smtp_port == 465:
        with smtplib.SMTP_SSL(s.smtp_host, s.smtp_port, timeout=10, context=ctx) as smtp:
            smtp.login(s.smtp_user, s.smtp_password)
            smtp.send_message(msg)
    else:
        with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=10) as smtp:
            smtp.starttls(context=ctx)
            smtp.login(s.smtp_user, s.smtp_password)
            smtp.send_message(msg)


def send(to: str, subject: str, body: str) -> bool:
    """True if handed to the mail server. Never raises: a mail outage must not break the page."""
    if not enabled() or "\n" in to or "\r" in to or "\n" in subject or "\r" in subject:
        return False
    try:
        _deliver(to, subject, body)
        return True
    except Exception:                                  # noqa: BLE001
        log.exception("could not send email")
        return False
