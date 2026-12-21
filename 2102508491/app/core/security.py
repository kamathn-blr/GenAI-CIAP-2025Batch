import base64
import hashlib
import hmac
import json
import os
import time
from typing import Optional, Dict, Any
from cryptography.fernet import Fernet
from app.core.config import settings

def _get_fernet_key(secret: str) -> bytes:
    # Derive a valid 32-byte URL-safe base64 key from secret
    digest = hashlib.sha256(secret.encode()).digest()
    return base64.urlsafe_b64encode(digest)

_fernet = Fernet(_get_fernet_key(settings.ENCRYPTION_KEY))

def encrypt_token(plain_token: str) -> str:
    """Encrypt sensitive OAuth tokens or passwords at rest."""
    if not plain_token:
        return ""
    return _fernet.encrypt(plain_token.encode()).decode()

def decrypt_token(encrypted_token: str) -> str:
    """Decrypt stored sensitive token."""
    if not encrypted_token:
        return ""
    try:
        return _fernet.decrypt(encrypted_token.encode()).decode()
    except Exception:
        return ""

def verify_telegram_secret(header_token: str, expected_token: str) -> bool:
    """Verify Telegram X-Telegram-Bot-Api-Secret-Token."""
    if not header_token or not expected_token:
        return False
    return hmac.compare_digest(header_token, expected_token)

def verify_slack_signature(signature: str, timestamp: str, body: bytes, signing_secret: str) -> bool:
    """Verify Slack X-Slack-Signature using HMAC SHA256."""
    if not signature or not timestamp or not signing_secret:
        return False
    sig_basestring = f"v0:{timestamp}:{body.decode('utf-8', errors='ignore')}".encode()
    my_sig = "v0=" + hmac.new(signing_secret.encode(), sig_basestring, hashlib.sha256).hexdigest()
    return hmac.compare_digest(my_sig, signature)

def compute_content_hash(text: str) -> str:
    """Compute sha256 hash of message content for idempotency and deduplication."""
    return hashlib.sha256(text.strip().encode("utf-8")).hexdigest()


def hash_password(password: str) -> str:
    """Hash a user password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = os.urandom(16).hex()
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: Optional[str]) -> bool:
    """Verify a plaintext password against a stored PBKDF2-SHA256 hash."""
    if not password or not stored_hash or "$" not in stored_hash:
        return False
    try:
        algo, salt, expected_hex = stored_hash.split("$", 2)
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
        return hmac.compare_digest(dk.hex(), expected_hex)
    except Exception:
        return False


def create_session_token(user_id: str, role: str = "student", ttl_seconds: int = 30 * 86400) -> str:
    """Create an HMAC-SHA256 signed session token so students stay authenticated after one login."""
    payload = {"uid": user_id, "role": role, "exp": int(time.time()) + ttl_seconds}
    payload_bytes = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).decode("utf-8").rstrip("=")
    sig = hmac.new(settings.SECRET_KEY.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload_b64}.{sig}"


def verify_session_token(token: str) -> Optional[Dict[str, Any]]:
    """Verify a signed session token and return its payload if valid and unexpired."""
    if not token or "." not in token:
        return None
    try:
        payload_b64, sig = token.rsplit(".", 1)
        expected_sig = hmac.new(
            settings.SECRET_KEY.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def create_telegram_link_code(user_id: str) -> str:
    """Create a <=64-char [A-Za-z0-9_-] Telegram deep-link payload signed with HMAC."""
    sig = hmac.new(settings.SECRET_KEY.encode("utf-8"), f"tglink:{user_id}".encode("utf-8"), hashlib.sha256).hexdigest()[:16]
    return f"link_{sig}_{user_id}"


def verify_telegram_link_code(code: str) -> Optional[str]:
    """Verify a Telegram deep-link payload and return the authenticated user_id."""
    if not code or not code.startswith("link_"):
        return None
    parts = code.split("_", 2)
    if len(parts) != 3:
        return None
    _, sig, user_id = parts
    expected = hmac.new(settings.SECRET_KEY.encode("utf-8"), f"tglink:{user_id}".encode("utf-8"), hashlib.sha256).hexdigest()[:16]
    if hmac.compare_digest(sig, expected):
        return user_id
    return None
