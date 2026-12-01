import imaplib
import email
from email.header import decode_header
from typing import List, Dict, Any
from app.core.config import settings
from app.core.logging import logger


def _decode_str(val: Any) -> str:
    if not val:
        return ""
    if isinstance(val, bytes):
        return val.decode("utf-8", errors="ignore")
    parts = decode_header(str(val))
    decoded = []
    for part, enc in parts:
        if isinstance(part, bytes):
            decoded.append(part.decode(enc or "utf-8", errors="ignore"))
        else:
            decoded.append(str(part))
    return "".join(decoded)


def poll_gmail_unread(imap_user: str = "", imap_password: str = "", limit: int = 5) -> List[Dict[str, Any]]:
    """
    Polls unread emails via Gmail IMAP using App Password (zero-OAuth real-time fallback).
    Returns list of raw email dicts ready for normalize_raw_event('gmail', ...).
    """
    user = imap_user or settings.GMAIL_IMAP_USER
    pwd = imap_password or settings.GMAIL_IMAP_APP_PASSWORD
    if not user or not pwd:
        return []

    results: List[Dict[str, Any]] = []
    try:
        mail = imaplib.IMAP4_SSL("imap.gmail.com", 993, timeout=10)
        mail.login(user, pwd)
        mail.select("INBOX")
        status, messages = mail.search(None, "UNSEEN")
        if status != "OK" or not messages[0]:
            mail.logout()
            return []

        msg_ids = messages[0].split()[-limit:]
        for mid in msg_ids:
            res_status, msg_data = mail.fetch(mid, "(RFC822)")
            if res_status != "OK":
                continue
            for response_part in msg_data:
                if isinstance(response_part, tuple):
                    msg = email.message_from_bytes(response_part[1])
                    subject = _decode_str(msg.get("Subject"))
                    sender = _decode_str(msg.get("From"))
                    msg_id_hdr = _decode_str(msg.get("Message-ID")) or mid.decode()

                    body = ""
                    if msg.is_multipart():
                        for part in msg.walk():
                            ctype = part.get_content_type()
                            if ctype == "text/plain" and "attachment" not in str(part.get("Content-Disposition", "")):
                                payload = part.get_payload(decode=True)
                                if payload:
                                    body += payload.decode("utf-8", errors="ignore")
                    else:
                        payload = msg.get_payload(decode=True)
                        if payload:
                            body = payload.decode("utf-8", errors="ignore")

                    results.append({
                        "id": msg_id_hdr,
                        "subject": subject,
                        "from": sender,
                        "body": f"Subject: {subject}\n\n{body[:2000]}"
                    })
        mail.logout()
    except Exception as e:
        logger.debug(f"[GmailIMAP] Poll error: {e}")

    return results
