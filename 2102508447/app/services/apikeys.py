"""API keys for the read-only REST API. Raw keys are shown once; only a keyed hash is stored."""
from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import ApiKey, User

MAX_ACTIVE = 5
MAX_PER_MINUTE = 60
MAX_NAME = 60
PREFIX = "ec_"


class RateLimited(Exception):
    def __init__(self, retry_after: int):
        self.retry_after = retry_after


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _hash(raw: str) -> str:
    # Domain-separated from session-token hashes, which use the same secret.
    return hmac.new(get_settings().secret_key.encode(), b"apikey:" + raw.encode(), hashlib.sha256).hexdigest()


def list_keys(db: Session, user_id: int) -> list[ApiKey]:
    return list(db.scalars(select(ApiKey).where(ApiKey.user_id == user_id).order_by(ApiKey.id.desc())))


def active_count(db: Session, user_id: int) -> int:
    return sum(1 for k in list_keys(db, user_id) if k.revoked_at is None)


def create_key(db: Session, user_id: int, name: str) -> tuple[ApiKey, str]:
    name = (name or "").strip()
    if not name or len(name) > MAX_NAME:
        raise ValueError(f"Give the key a name of 1 to {MAX_NAME} characters.")
    if active_count(db, user_id) >= MAX_ACTIVE:
        raise ValueError(f"You can have {MAX_ACTIVE} active keys. Revoke one to make another.")
    raw = PREFIX + secrets.token_urlsafe(32)
    row = ApiKey(user_id=user_id, name=name, prefix=raw[:10], key_hash=_hash(raw))
    db.add(row)
    db.commit()
    return row, raw


def revoke_key(db: Session, user_id: int, key_id: int) -> bool:
    row = db.get(ApiKey, key_id)
    if row is None or row.user_id != user_id or row.revoked_at is not None:
        return False
    row.revoked_at = _now()
    db.commit()
    return True


def authenticate(db: Session, raw: str | None) -> User | None:
    """The key's owner, or None. Raises RateLimited when the key is over its per-minute allowance."""
    if not raw or len(raw) > 200 or not raw.startswith(PREFIX):
        return None
    row = db.scalars(select(ApiKey).where(ApiKey.key_hash == _hash(raw))).first()
    if row is None or row.revoked_at is not None:
        return None
    now = _now()
    if row.window_start is None or now - row.window_start >= timedelta(minutes=1):
        row.window_start, row.window_count = now, 0
    if row.window_count >= MAX_PER_MINUTE:
        raise RateLimited(max(1, 60 - int((now - row.window_start).total_seconds())))
    row.window_count += 1
    row.last_used_at = now
    db.commit()
    return db.get(User, row.user_id)
