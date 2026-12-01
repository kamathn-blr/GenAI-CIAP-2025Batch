import uuid
import hashlib
from datetime import datetime
from typing import Dict, Any, List, Optional
from app.models.schemas import UnifiedMessage, AttachmentSchema, ChannelInfo, SenderInfo

def generate_message_hash(text: str, attachments: List[AttachmentSchema] = None) -> str:
    """Generate SHA256 of content to prevent duplicate processing."""
    att_str = ",".join(a.name for a in (attachments or []))
    content = f"{text.strip()}|{att_str}".encode("utf-8")
    return hashlib.sha256(content).hexdigest()

def normalize_raw_event(
    source: str,
    raw_payload: Dict[str, Any],
    user_id: str = "default-user",
    connector_id: str = "default-connector"
) -> UnifiedMessage:
    """
    Convert raw platform-specific payload into standard UnifiedMessage (PDF Section 6).
    Handles Telegram, Slack, Gmail, WhatsApp, and generic Ingest.
    """
    msg_id = str(uuid.uuid4())
    now = datetime.utcnow()
    text = ""
    sender_name = "Unknown"
    sender_id = "unknown"
    channel_id = "default"
    channel_name = "Direct"
    channel_type = "group"
    reply_to = None
    permalink = None
    attachments: List[AttachmentSchema] = []

    if source == "telegram":
        # Raw Telegram webhook Update payload
        msg_obj = raw_payload.get("message") or raw_payload.get("channel_post") or raw_payload
        msg_id = str(msg_obj.get("message_id", msg_id))
        text = msg_obj.get("text") or msg_obj.get("caption", "")
        
        from_user = msg_obj.get("from") or {}
        sender_id = str(from_user.get("id", "telegram_user"))
        sender_name = from_user.get("first_name", "") + " " + from_user.get("last_name", "")
        sender_name = sender_name.strip() or from_user.get("username", "Telegram User")
        
        chat = msg_obj.get("chat") or {}
        channel_id = str(chat.get("id", "telegram_chat"))
        channel_name = chat.get("title") or chat.get("username") or "Telegram Chat"
        channel_type = chat.get("type", "group")
        
        if msg_obj.get("reply_to_message"):
            reply_to = str(msg_obj["reply_to_message"].get("message_id"))
            
        if chat.get("username"):
            permalink = f"https://t.me/{chat['username']}/{msg_id}"
            
        if "document" in msg_obj:
            doc = msg_obj["document"]
            attachments.append(AttachmentSchema(
                type="document",
                name=doc.get("file_name", "document"),
                ref=doc.get("file_id")
            ))

    elif source == "slack":
        event = raw_payload.get("event", raw_payload)
        msg_id = event.get("client_msg_id") or event.get("ts", msg_id)
        text = event.get("text", "")
        sender_id = event.get("user", "slack_user")
        sender_name = f"User {sender_id}"
        channel_id = event.get("channel", "slack_channel")
        channel_name = f"Channel #{channel_id}"
        reply_to = event.get("thread_ts")

    elif source == "gmail":
        # Gmail notification or processed email
        msg_id = raw_payload.get("id", msg_id)
        text = raw_payload.get("body", raw_payload.get("snippet", ""))
        sender_name = raw_payload.get("from", "Sender")
        sender_id = sender_name
        channel_name = raw_payload.get("subject", "Email Inbox")
        channel_id = "inbox"
        channel_type = "dm"
        permalink = raw_payload.get("permalink")

    elif source == "whatsapp":
        # WhatsApp message or forwarded text
        text = raw_payload.get("text", "")
        sender_name = raw_payload.get("sender", "WhatsApp Contact")
        sender_id = raw_payload.get("sender_id", "wa_sender")
        channel_name = raw_payload.get("chat_name", "WhatsApp Group")
        channel_id = raw_payload.get("chat_id", "wa_chat")
        
    else:  # Generic ingest / share-to-app endpoint (PDF Section 5.3 & 15)
        text = raw_payload.get("text", "")
        sender_name = raw_payload.get("sender", "Self")
        sender_id = raw_payload.get("sender_id", "user")
        channel_name = raw_payload.get("channel_name", "Universal Ingest")
        channel_id = raw_payload.get("channel_id", "ingest")
        permalink = raw_payload.get("permalink")
        
        # Ingest attachments
        for att in raw_payload.get("attachments", []):
            if isinstance(att, dict):
                attachments.append(AttachmentSchema(**att))

    # Also check if explicit attachments were passed in raw_payload
    if "attachments" in raw_payload and isinstance(raw_payload["attachments"], list):
        for att in raw_payload["attachments"]:
            if isinstance(att, dict):
                attachments.append(AttachmentSchema(**att))
            elif isinstance(att, AttachmentSchema):
                attachments.append(att)

    # Parse timestamp if present
    timestamp = now
    if "timestamp" in raw_payload:
        try:
            if isinstance(raw_payload["timestamp"], (int, float)):
                timestamp = datetime.fromtimestamp(raw_payload["timestamp"])
            elif isinstance(raw_payload["timestamp"], str):
                timestamp = datetime.fromisoformat(raw_payload["timestamp"].replace("Z", "+00:00"))
        except Exception:
            timestamp = now

    raw_hash = generate_message_hash(text, attachments)

    return UnifiedMessage(
        id=str(msg_id),
        user_id=user_id,
        connector_id=connector_id,
        source=source,
        channel=ChannelInfo(id=str(channel_id), name=str(channel_name), type=channel_type),
        sender=SenderInfo(id=str(sender_id), name=str(sender_name), is_self=False),
        timestamp=timestamp,
        text=text,
        language=raw_payload.get("language", "en"),
        reply_to=reply_to,
        attachments=attachments,
        permalink=permalink,
        raw_hash=raw_hash
    )
