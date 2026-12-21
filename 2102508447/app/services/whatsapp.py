"""WhatsApp bot on Meta's Cloud API.

Inbound: Meta POSTs signed JSON to /whatsapp/webhook. We verify X-Hub-Signature-256 over the raw body,
ignore anything unsigned, de-duplicate retries by message id, and answer each message exactly once.
Accounts are linked by a one-time code typed in WhatsApp; the phone number is kept only as a keyed hash.
"""
from __future__ import annotations

import hashlib
import hmac
import logging
import re
import secrets
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import User, WhatsappCode, WhatsappLink, WhatsappMessage
from app.periods import today_for
from app.services import chat as chat_svc
from app.services.profile import get_profile

log = logging.getLogger("app.whatsapp")

GRAPH = "https://graph.facebook.com/v21.0"
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"        # no 0/O/1/I
CODE_LENGTH = 8
CODE_MINUTES = 10
MAX_REPLY = 3900
UNKNOWN_INBOUND_PER_HOUR = 20
HELP = ("I'm your Expense Coach. Tell me what you spent (\"450 on lunch\"), ask how the month is going, "
        "or ask for advice.\n\nCommands:\n*help* - this message\n*unlink* - disconnect this number")
LIMIT_REPLY = (f"You've reached the limit of {chat_svc.MAX_MESSAGES_PER_HOUR} messages per hour. "
               "Please try again a little later.")
_LINK = re.compile(r"^\s*link\s+([A-Za-z0-9]{4,16})\s*$", re.IGNORECASE)


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def enabled() -> bool:
    s = get_settings()
    return bool(s.whatsapp_app_secret and s.whatsapp_verify_token)


def public_number() -> str:
    return get_settings().whatsapp_number


# ---- verification ----------------------------------------------------------------------------
def verify_handshake(mode: str | None, token: str | None, challenge: str | None) -> str | None:
    if mode == "subscribe" and token and challenge is not None and \
            hmac.compare_digest(token.encode(), get_settings().whatsapp_verify_token.encode()):
        return challenge
    return None


def verify_signature(raw: bytes, header: str | None) -> bool:
    if not header or not header.startswith("sha256="):
        return False
    want = hmac.new(get_settings().whatsapp_app_secret.encode(), raw, hashlib.sha256).hexdigest()
    return hmac.compare_digest(want, header[7:])


# ---- identity --------------------------------------------------------------------------------
def _phone_hash(phone: str) -> str:
    """Keyed hash of the digits: the database never holds a usable phone number."""
    digits = re.sub(r"\D", "", phone)[:20]
    return hmac.new(get_settings().secret_key.encode(), b"wa:" + digits.encode(), hashlib.sha256).hexdigest()


def create_link_code(db: Session, user_id: int) -> str:
    db.execute(delete(WhatsappCode).where(WhatsappCode.user_id == user_id))
    code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
    db.add(WhatsappCode(user_id=user_id, code=code, expires_at=_now() + timedelta(minutes=CODE_MINUTES)))
    db.commit()
    return code


def is_linked(db: Session, user_id: int) -> bool:
    return db.scalars(select(WhatsappLink).where(WhatsappLink.user_id == user_id)).first() is not None


def unlink_user(db: Session, user_id: int) -> None:
    db.execute(delete(WhatsappLink).where(WhatsappLink.user_id == user_id))
    db.execute(delete(WhatsappCode).where(WhatsappCode.user_id == user_id))
    db.commit()


# ---- sending ---------------------------------------------------------------------------------
def _post_message(to: str, body: str) -> None:
    s = get_settings()
    if not (s.whatsapp_access_token and s.whatsapp_phone_number_id):
        log.warning("WhatsApp sending is not configured; reply dropped")
        return
    r = httpx.post(f"{GRAPH}/{s.whatsapp_phone_number_id}/messages", timeout=10.0,
                   headers={"Authorization": f"Bearer {s.whatsapp_access_token}"},
                   json={"messaging_product": "whatsapp", "to": to, "type": "text",
                         "text": {"preview_url": False, "body": body}})
    if r.status_code >= 300:
        log.warning("WhatsApp send failed: %s", r.status_code)


def to_whatsapp(text: str) -> str:
    """The coach writes Markdown; WhatsApp understands *bold*, _italic_ and plain lines."""
    out = []
    for line in (text or "").replace("\r", "").split("\n"):
        if re.match(r"^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$", line) and "|" in line:
            continue                                                      # table divider
        if line.strip().startswith("|"):
            line = "  ".join(c.strip() for c in line.strip().strip("|").split("|"))
        heading = re.match(r"^\s*#{1,6}\s+(.*)$", line)
        if heading:
            line = f"*{heading.group(1).strip()}*"
        line = re.sub(r"^\s*[-*]\s+", "• ", line)
        out.append(re.sub(r"\*\*(.+?)\*\*", r"*\1*", line))
    result = re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip()
    return result if len(result) <= MAX_REPLY else result[:MAX_REPLY].rstrip() + "…"


def _reply(db: Session, phone: str, phash: str, body: str) -> None:
    """Send one message; a sending failure is logged, never raised."""
    try:
        db.add(WhatsappMessage(wa_message_id="out-" + secrets.token_hex(12), phone_hash=phash, direction="out"))
        db.commit()
        _post_message(phone, to_whatsapp(body))
    except Exception:                                  # noqa: BLE001
        log.exception("could not send WhatsApp reply")
        db.rollback()


# ---- handling --------------------------------------------------------------------------------
def _count(db: Session, phash: str, direction: str, minutes: int = 60) -> int:
    return db.scalar(select(func.count()).select_from(WhatsappMessage).where(
        WhatsappMessage.phone_hash == phash, WhatsappMessage.direction == direction,
        WhatsappMessage.created_at >= _now() - timedelta(minutes=minutes))) or 0


def _try_link(db: Session, phone: str, phash: str, code: str) -> str:
    row = db.scalars(select(WhatsappCode).where(WhatsappCode.code == code.upper())).first()
    if row is None or row.expires_at <= _now():
        return "That code didn't work or has expired. Open Settings in Expense Coach and make a new one."
    taken = db.scalars(select(WhatsappLink).where(WhatsappLink.phone_hash == phash)).first()
    if taken is not None and taken.user_id != row.user_id:
        return "This number is already connected to another account. Send *unlink* from it first."
    db.execute(delete(WhatsappLink).where(WhatsappLink.user_id == row.user_id))
    db.add(WhatsappLink(user_id=row.user_id, phone_hash=phash))
    db.delete(row)
    db.commit()
    return "Connected. Tell me what you spent, or ask how your month is going. Send *help* any time."


def _handle_message(db: Session, msg: dict, llm) -> None:
    phone, mid = str(msg.get("from") or ""), str(msg.get("id") or "")
    if not phone or not mid or len(mid) > 120:
        return
    phash = _phone_hash(phone)
    try:
        db.add(WhatsappMessage(wa_message_id=mid, phone_hash=phash, direction="in"))
        db.commit()
    except IntegrityError:                             # Meta retried a message we already handled
        db.rollback()
        return
    text = ((msg.get("text") or {}).get("body") or "").strip() if msg.get("type") == "text" else None
    link = db.scalars(select(WhatsappLink).where(WhatsappLink.phone_hash == phash)).first()
    if text is None:
        return _reply(db, phone, phash, "I can only read text messages for now. Type what you spent, "
                                        "like \"450 on lunch\".")
    command = text.lower()
    if command in {"unlink", "stop", "disconnect"} and link is not None:
        unlink_user(db, link.user_id)
        return _reply(db, phone, phash, "Disconnected. This number no longer reaches your account.")
    m = _LINK.match(text)
    if link is None:
        if _count(db, phash, "in") > UNKNOWN_INBOUND_PER_HOUR:
            return                                     # a stranger hammering the bot gets silence
        if m:
            return _reply(db, phone, phash, _try_link(db, phone, phash, m.group(1)))
        if _count(db, phash, "out") >= 1:
            return
        site = "Expense Coach"
        return _reply(db, phone, phash, f"Hi! I'm {site}. To use me here, open Settings in {site}, choose "
                                        "Connect WhatsApp, and send me the code it shows, like: link ABCD2345")
    if m:
        return _reply(db, phone, phash, "This number is already connected. Send *unlink* first to switch accounts.")
    if command in {"help", "hi help", "?"}:
        return _reply(db, phone, phash, HELP)
    user = db.get(User, link.user_id)
    if user is None:
        return
    if len(text) > chat_svc.MAX_TEXT:
        return _reply(db, phone, phash, f"That message is too long. Keep it under {chat_svc.MAX_TEXT} characters.")
    profile = get_profile(db, user.id)
    today = today_for(profile.timezone if profile else "Asia/Kolkata")
    try:
        result = chat_svc.exchange(db, user, text, llm, today)
    except chat_svc.ChatLimitReached:
        return _reply(db, phone, phash, LIMIT_REPLY)
    _reply(db, phone, phash, result.reply)


def handle_payload(db: Session, body: dict, llm) -> None:
    """Process every inbound text in a Meta payload. Delivery/read receipts are ignored."""
    for entry in body.get("entry") or []:
        for change in entry.get("changes") or []:
            for msg in (change.get("value") or {}).get("messages") or []:
                try:
                    _handle_message(db, msg, llm)
                except Exception:                      # noqa: BLE001 - one bad message must not drop the rest
                    log.exception("WhatsApp message failed")
                    db.rollback()
