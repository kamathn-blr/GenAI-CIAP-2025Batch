"""Webhooks: signed JSON events pushed to a URL the user owns.

Safety: https only, no credentials in the URL, and the host must resolve to public addresses only
(checked when the webhook is saved AND again on every delivery, so a later DNS change can't aim it
at an internal address). Redirects are never followed. A failing receiver can never break the
action that triggered the event, and is switched off after repeated failures.
"""
from __future__ import annotations

import hashlib
import hmac
import ipaddress
import json
import logging
import secrets
import socket
import time
from datetime import datetime, timezone
from urllib.parse import urlparse

import httpx
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Webhook, WebhookDelivery

log = logging.getLogger("app.webhooks")

MAX_WEBHOOKS = 5
MAX_URL = 500
MAX_CONSECUTIVE_FAILURES = 10
KEEP_DELIVERIES = 50
TIMEOUT_SECONDS = 3.0
REPLAY_TOLERANCE = 300
EVENTS = ("expense.created", "expense.updated", "expense.deleted", "budget.updated", "import.completed")
_BLOCKED_SUFFIXES = (".localhost", ".local", ".internal", ".lan", ".home.arpa")


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


# ---- network seams (replaced in tests) -------------------------------------------------------
def _resolve(host: str) -> list[str]:
    try:
        return sorted({info[4][0] for info in socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)})
    except OSError:
        return []


def _send(url: str, body: bytes, headers: dict) -> int:
    return httpx.post(url, content=body, headers=headers, timeout=TIMEOUT_SECONDS, follow_redirects=False).status_code


# ---- URL safety ------------------------------------------------------------------------------
def _is_public(addr: str) -> bool:
    try:
        ip = ipaddress.ip_address(addr)
    except ValueError:
        return False
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return ip.is_global and not ip.is_multicast


def check_host(host: str) -> None:
    """Raise ValueError unless the host is a name or address that only points at the public internet."""
    h = host.strip("[]").lower()
    if not h or h == "localhost" or h.endswith(_BLOCKED_SUFFIXES):
        raise ValueError("That address points at a private or local network. Use a public https URL.")
    try:
        ipaddress.ip_address(h)
        addrs = [h]
    except ValueError:
        addrs = _resolve(h)
        if not addrs:
            raise ValueError("That address couldn't be found. Check the URL.")
    if not all(_is_public(a) for a in addrs):
        raise ValueError("That address points at a private or local network. Use a public https URL.")


def validate_url(url: str) -> str:
    url = (url or "").strip()
    if not url or len(url) > MAX_URL:
        raise ValueError(f"Enter a URL of up to {MAX_URL} characters.")
    try:
        p = urlparse(url)
        port = p.port
    except ValueError:
        raise ValueError("That doesn't look like a valid URL.")
    if p.scheme != "https" or not p.hostname:
        raise ValueError("The URL must start with https://")
    if p.username or p.password:
        raise ValueError("Don't put a username or password in the URL.")
    if port not in (None, 443, 8443):
        raise ValueError("Use the standard https port (443 or 8443).")
    check_host(p.hostname)
    return url


def _clean_events(events: str) -> str:
    chosen = [e.strip() for e in (events or "*").split(",") if e.strip()]
    if not chosen or "*" in chosen:
        return "*"
    bad = [e for e in chosen if e not in EVENTS]
    if bad:
        raise ValueError(f"Unknown event: {bad[0]}")
    return ",".join(dict.fromkeys(chosen))


# ---- secrets and signatures ------------------------------------------------------------------
def secret_for(hook: Webhook) -> str:
    """Derived from the server secret + webhook id + version: nothing sensitive stored; rotating bumps the version."""
    mac = hmac.new(get_settings().secret_key.encode(), f"webhook:{hook.id}:{hook.secret_version}".encode(),
                   hashlib.sha256).hexdigest()
    return "whsec_" + mac[:48]


def sign(secret: str, body: bytes, timestamp: int | None = None) -> str:
    t = int(time.time()) if timestamp is None else timestamp
    mac = hmac.new(secret.encode(), f"{t}.".encode() + body, hashlib.sha256).hexdigest()
    return f"t={t},v1={mac}"


def verify(secret: str, body: bytes, header: str, now: float | None = None,
           tolerance: int = REPLAY_TOLERANCE) -> bool:
    """For receivers (and our docs/tests): constant-time check plus a replay window."""
    try:
        parts = dict(p.split("=", 1) for p in header.split(","))
        t, got = int(parts["t"]), parts["v1"]
    except (ValueError, KeyError):
        return False
    if abs((time.time() if now is None else now) - t) > tolerance:
        return False
    want = hmac.new(secret.encode(), f"{t}.".encode() + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(want, got)


# ---- management ------------------------------------------------------------------------------
def list_webhooks(db: Session, user_id: int) -> list[Webhook]:
    return list(db.scalars(select(Webhook).where(Webhook.user_id == user_id).order_by(Webhook.id)))


def recent_deliveries(db: Session, user_id: int, limit: int = 10) -> list[WebhookDelivery]:
    return list(db.scalars(
        select(WebhookDelivery).join(Webhook, Webhook.id == WebhookDelivery.webhook_id)
        .where(Webhook.user_id == user_id).order_by(WebhookDelivery.id.desc()).limit(limit)))


def create_webhook(db: Session, user_id: int, url: str, events: str = "*") -> Webhook:
    url = validate_url(url)
    events = _clean_events(events)
    if len(list_webhooks(db, user_id)) >= MAX_WEBHOOKS:
        raise ValueError(f"You can have {MAX_WEBHOOKS} webhooks. Delete one to add another.")
    hook = Webhook(user_id=user_id, url=url, events=events)
    db.add(hook)
    db.commit()
    return hook


def _own(db: Session, user_id: int, hook_id: int) -> Webhook | None:
    hook = db.get(Webhook, hook_id)
    return hook if hook is not None and hook.user_id == user_id else None


def delete_webhook(db: Session, user_id: int, hook_id: int) -> bool:
    hook = _own(db, user_id, hook_id)
    if hook is None:
        return False
    db.delete(hook)
    db.commit()
    return True


def rotate_secret(db: Session, user_id: int, hook_id: int) -> bool:
    hook = _own(db, user_id, hook_id)
    if hook is None:
        return False
    hook.secret_version += 1
    db.commit()
    return True


# ---- delivery --------------------------------------------------------------------------------
def _attempt(db: Session, hook: Webhook, d: WebhookDelivery) -> bool:
    """One delivery attempt. Records the outcome; never raises."""
    d.attempts += 1
    ok, code, err = False, None, None
    try:
        check_host(urlparse(hook.url).hostname or "")
    except ValueError:
        err = "blocked: the address no longer points at a public host"
    else:
        body = d.payload.encode()
        headers = {"Content-Type": "application/json", "User-Agent": "ExpenseCoach-Webhook/1",
                   "X-ExpenseCoach-Event": d.event, "X-ExpenseCoach-Delivery": d.event_id,
                   "X-ExpenseCoach-Signature": sign(secret_for(hook), body)}
        try:
            code = _send(hook.url, body, headers)
            ok = 200 <= code < 300
            if not ok:
                err = f"receiver answered {code}"
        except Exception as exc:                      # noqa: BLE001 - any failure is just a failed delivery
            err = f"{type(exc).__name__}: could not reach the receiver"[:200]
    d.status = "delivered" if ok else "failed"
    d.response_code = code
    d.error = None if ok else err
    d.delivered_at = _now() if ok else None
    if ok:
        hook.consecutive_failures = 0
    else:
        hook.consecutive_failures += 1
        if hook.consecutive_failures >= MAX_CONSECUTIVE_FAILURES and hook.active:
            hook.active = False
            hook.disabled_reason = "Switched off after repeated failures. Send a test to switch it back on."
    db.commit()
    return ok


def _trim(db: Session, hook_id: int) -> None:
    ids = list(db.scalars(select(WebhookDelivery.id).where(WebhookDelivery.webhook_id == hook_id)
                          .order_by(WebhookDelivery.id.desc()).offset(KEEP_DELIVERIES)))
    if ids:
        db.execute(delete(WebhookDelivery).where(WebhookDelivery.id.in_(ids)))
        db.commit()


def _queue(db: Session, hook: Webhook, event: str, data: dict) -> WebhookDelivery:
    event_id = "evt_" + secrets.token_hex(10)
    payload = json.dumps({"id": event_id, "type": event, "created": _now().isoformat() + "Z", "data": data},
                         separators=(",", ":"), default=str)
    d = WebhookDelivery(webhook_id=hook.id, event=event, event_id=event_id, payload=payload)
    db.add(d)
    db.flush()
    return d


def emit(db: Session, user_id: int, event: str, data: dict) -> None:
    """Tell this user's webhooks that something happened. Never raises, never blocks the caller for long."""
    try:
        for hook in list_webhooks(db, user_id):
            if not hook.active or (hook.events != "*" and event not in hook.events.split(",")):
                continue
            d = _queue(db, hook, event, data)
            _attempt(db, hook, d)
            _trim(db, hook.id)
    except Exception:                                  # noqa: BLE001
        log.exception("webhook emit failed for user %s", user_id)
        try:
            db.rollback()
        except Exception:                              # noqa: BLE001
            pass


def send_test(db: Session, user_id: int, hook_id: int) -> bool:
    hook = _own(db, user_id, hook_id)
    if hook is None:
        return False
    d = _queue(db, hook, "webhook.test", {"message": "This is a test event from Expense Coach."})
    ok = _attempt(db, hook, d)
    if ok and not hook.active:
        hook.active, hook.disabled_reason = True, None
        db.commit()
    _trim(db, hook.id)
    return ok


def resend(db: Session, user_id: int, delivery_id: int) -> bool:
    d = db.get(WebhookDelivery, delivery_id)
    hook = _own(db, user_id, d.webhook_id) if d is not None else None
    if d is None or hook is None:
        return False
    return _attempt(db, hook, d)
