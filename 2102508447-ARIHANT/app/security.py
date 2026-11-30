from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import LoginAttempt, User, UserSession

COOKIE = "session"
MAX_FAILURES = 5
WINDOW = timedelta(minutes=15)

_hasher = PasswordHasher()
_DUMMY_HASH = _hasher.hash("dummy-password-for-timing")


class LoginRequired(Exception):
    pass


def hash_password(pw: str) -> str:
    return _hasher.hash(pw)


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return _hasher.verify(hashed, pw)
    except (VerificationError, InvalidHashError):
        return False


def burn_verify() -> None:
    """Spend similar time for unknown emails so timing doesn't reveal accounts."""
    verify_password("x", _DUMMY_HASH)


SESSION_DAYS = 7          # absolute lifetime, however active
IDLE_HOURS = 8            # signed out after this long without a request
TOUCH_AFTER = timedelta(minutes=10)
MAX_PASSWORD = 256


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _token_hash(token: str) -> str:
    """Keyed hash: a leaked database alone cannot be turned into working cookies."""
    return hmac.new(get_settings().secret_key.encode(), token.encode(), hashlib.sha256).hexdigest()


def new_session(db: Session, user_id: int, request: Request | None = None) -> str:
    token = secrets.token_urlsafe(32)
    now = _now()
    agent = ((request.headers.get("user-agent") or "")[:200] or None) if request is not None else None
    db.add(UserSession(user_id=user_id, token_hash=_token_hash(token), created_at=now, last_seen_at=now,
                       expires_at=now + timedelta(days=SESSION_DAYS), user_agent=agent))
    db.commit()
    return token


def set_session(response, token: str) -> None:
    response.set_cookie(COOKIE, token, max_age=SESSION_DAYS * 24 * 3600, httponly=True, samesite="lax",
                        secure=get_settings().production, path="/")


def clear_session(response) -> None:
    response.delete_cookie(COOKIE, path="/")


def current_session(request: Request, db: Session) -> UserSession | None:
    token = request.cookies.get(COOKIE)
    if not token or len(token) > 200:
        return None
    row = db.scalars(select(UserSession).where(UserSession.token_hash == _token_hash(token))).first()
    if row is None:
        return None
    if row.expires_at <= _now() or _now() - row.last_seen_at > timedelta(hours=IDLE_HOURS):
        db.delete(row)
        db.commit()
        return None
    return row


def user_from_request(request: Request, db: Session) -> User | None:
    row = current_session(request, db)
    if row is None:
        return None
    now = _now()
    if now - row.last_seen_at > TOUCH_AFTER:      # throttled: not a write on every page view
        row.last_seen_at = now
        db.commit()
    return db.get(User, row.user_id)


def end_session(request: Request, db: Session) -> None:
    row = current_session(request, db)
    if row is not None:
        db.delete(row)
        db.commit()


def end_other_sessions(request: Request, db: Session, user_id: int) -> None:
    keep = current_session(request, db)
    q = delete(UserSession).where(UserSession.user_id == user_id)
    if keep is not None:
        q = q.where(UserSession.id != keep.id)
    db.execute(q)
    db.commit()


def end_all_sessions(db: Session, user_id: int) -> None:
    db.execute(delete(UserSession).where(UserSession.user_id == user_id))
    db.commit()


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    user = user_from_request(request, db)
    if user is None:
        raise LoginRequired()
    return user


MAX_PER_IP = 20          # one address trying many accounts
MAX_PER_ACCOUNT = 12     # many addresses trying one account


def _keys(email: str, ip: str) -> list[tuple[str, int]]:
    return [(f"{email.lower()}|{ip}", MAX_FAILURES), (f"ip:{ip}", MAX_PER_IP),
            (f"acct:{email.lower()}"[:320], MAX_PER_ACCOUNT)]


def check_login_rate(db: Session, email: str, ip: str) -> None:
    cutoff = _now() - WINDOW
    for key, limit in _keys(email, ip):
        count = db.scalar(select(func.count()).select_from(LoginAttempt)
                          .where(LoginAttempt.key == key, LoginAttempt.at >= cutoff))
        if count >= limit:
            raise HTTPException(429, "Too many failed attempts. Try again in 15 minutes.")


def record_failed_login(db: Session, email: str, ip: str) -> None:
    now = _now()
    for key, _ in _keys(email, ip):
        db.add(LoginAttempt(key=key, at=now))
    db.commit()


def clear_failed_logins(db: Session, email: str, ip: str) -> None:
    db.execute(delete(LoginAttempt).where(LoginAttempt.key == f"{email.lower()}|{ip}"))
    db.commit()
