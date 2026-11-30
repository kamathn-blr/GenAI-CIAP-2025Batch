"""Forgot password: a 6-digit emailed code, hashed at rest, single use, 10 minutes, 5 tries."""
from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import PasswordReset, User
from app.security import MAX_PASSWORD, end_all_sessions, hash_password
from app.services import mailer

CODE_MINUTES = 10
MAX_ATTEMPTS = 5
MAX_PER_HOUR = 5
RESEND_SECONDS = 60


class ResetError(Exception):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _hash(user_id: int, code: str) -> str:
    return hmac.new(get_settings().secret_key.encode(), f"pwreset:{user_id}:{code}".encode(),
                    hashlib.sha256).hexdigest()


def request_reset(db: Session, email: str) -> None:
    """Email a code if this address has an account. Says nothing either way, so addresses can't be probed."""
    email = (email or "").strip().lower()
    if "@" not in email or len(email) > 254 or not mailer.enabled():
        return
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        return
    now = _now()
    recent = list(db.scalars(select(PasswordReset).where(
        PasswordReset.user_id == user.id, PasswordReset.created_at >= now - timedelta(hours=1))))
    if len(recent) >= MAX_PER_HOUR:
        return
    if any(now - r.created_at < timedelta(seconds=RESEND_SECONDS) for r in recent):
        return
    code = f"{secrets.randbelow(1_000_000):06d}"
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id,
                                           PasswordReset.created_at < now - timedelta(hours=1)))
    for r in recent:                                   # only the newest code is ever valid
        r.attempts = MAX_ATTEMPTS
    db.add(PasswordReset(user_id=user.id, code_hash=_hash(user.id, code), created_at=now,
                         expires_at=now + timedelta(minutes=CODE_MINUTES)))
    db.commit()
    mailer.send(email, "Your Expense Coach code",
                f"Your Expense Coach password reset code is {code}.\n\nIt works for {CODE_MINUTES} minutes "
                "and only once. If you didn't ask for it, ignore this email: your password has not changed.")


def confirm_reset(db: Session, email: str, code: str, new_password: str, confirm: str) -> None:
    """Set the new password if the code is right. Raises ResetError with a message safe to show."""
    generic = ResetError("That code didn't work or has expired. Ask for a new one.")
    email = (email or "").strip().lower()
    code = (code or "").strip()
    if len(new_password) < 8:
        raise ResetError("Your new password needs at least 8 characters.")
    if len(new_password) > MAX_PASSWORD:
        raise ResetError(f"That password is too long (the limit is {MAX_PASSWORD} characters).")
    if new_password != confirm:
        raise ResetError("The two passwords don't match.")
    user = db.scalar(select(User).where(User.email == email)) if "@" in email and len(email) <= 254 else None
    if user is None or not (code.isdigit() and len(code) == 6):
        raise generic
    row = db.scalars(select(PasswordReset).where(PasswordReset.user_id == user.id)
                     .order_by(PasswordReset.id.desc())).first()
    if row is None or row.expires_at <= _now() or row.attempts >= MAX_ATTEMPTS:
        raise generic
    if not hmac.compare_digest(row.code_hash, _hash(user.id, code)):
        row.attempts += 1
        db.commit()
        raise generic
    user.password_hash = hash_password(new_password)
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id))
    db.commit()
    end_all_sessions(db, user.id)                      # whoever had the old password is signed out everywhere
