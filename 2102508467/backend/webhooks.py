import os
import json
import uuid
import hmac
import hashlib
import secrets
import logging
import ipaddress
import socket
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import requests
from config import Config

logger = logging.getLogger(__name__)

SUPPORTED_EVENTS = ['analysis.completed', 'webhook.test', 'test.ping']

def _get_webhooks_file() -> Path:
    """
    Returns path to webhooks.json.
    On Vercel, the project directory is read-only, so /tmp is used.
    Locally, backend/data/ is used.
    """
    if os.environ.get('VERCEL'):
        return Path('/tmp/data/webhooks.json')
    return Path(__file__).resolve().parent / 'data' / 'webhooks.json'

get_webhooks_file = _get_webhooks_file

def _load_webhooks() -> dict:
    """Loads webhooks from local JSON storage."""
    wh_file = _get_webhooks_file()
    if not wh_file.exists():
        return {}
    try:
        with open(wh_file, 'r', encoding='utf-8') as f:
            content = f.read().strip()
            if not content:
                return {}
            return json.loads(content)
    except Exception as e:
        logger.error(f"Failed to read webhooks file: {e}")
        return {}

def _save_webhooks(data: dict):
    """Saves webhooks dictionary to JSON storage lazily."""
    wh_file = _get_webhooks_file()
    try:
        wh_file.parent.mkdir(parents=True, exist_ok=True)
        with open(wh_file, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2)
    except Exception as e:
        logger.error(f"Failed to save webhooks file: {e}")

def _is_private_or_internal_ip(hostname: str) -> bool:
    """Checks if hostname resolves to private, loopback, or cloud-metadata IP."""
    # Direct hostname block
    if hostname.lower() in ('169.254.169.254', 'metadata.google.internal', 'metadata', 'instance-data'):
        return True

    try:
        ip = ipaddress.ip_address(hostname)
        return ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved
    except ValueError:
        pass

    # Resolve hostname
    try:
        resolved_ips = socket.getaddrinfo(hostname, None)
        for entry in resolved_ips:
            ip_str = entry[4][0]
            ip = ipaddress.ip_address(ip_str)
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                return True
    except Exception:
        # If unresolvable, let validate handle or disallow
        pass

    return False

def validate_webhook_url(url: str) -> tuple[bool, str]:
    """
    Validates webhook URL:
    - Only allow https:// URLs
    - Allow http://localhost / 127.0.0.1 only when Config.DEBUG is True or not on Vercel
    - Reject private/internal IP ranges to prevent SSRF
    """
    if not url or not isinstance(url, str):
        return False, "URL must be a non-empty string."

    try:
        parsed = urlparse(url.strip())
    except Exception:
        return False, "Malformed URL format."

    if parsed.scheme not in ('https', 'http'):
        return False, "Webhook URL must use HTTP or HTTPS protocol."

    hostname = (parsed.hostname or '').strip().lower()
    if not hostname:
        return False, "Webhook URL is missing a valid hostname."

    is_localhost = hostname in ('localhost', '127.0.0.1')
    is_local_dev = Config.DEBUG or not os.environ.get('VERCEL')

    if parsed.scheme == 'http':
        if not (is_localhost and is_local_dev):
            return False, "External webhook URLs must use HTTPS."
    elif parsed.scheme != 'https':
        return False, "Webhook URL must use HTTPS."

    # SSRF Protection: check private/internal IP ranges (unless local dev localhost)
    if not (is_localhost and is_local_dev):
        if _is_private_or_internal_ip(hostname):
            return False, "Targeting private, loopback, or cloud-internal IP ranges is prohibited."

    return True, ""

def generate_signature(secret: str, payload_bytes: bytes) -> str:
    """Computes HMAC-SHA256 signature for outgoing webhook payload."""
    return hmac.new(secret.encode('utf-8'), payload_bytes, hashlib.sha256).hexdigest()

def register_webhook(client_name: str, url: str, events: list = None) -> tuple[dict | None, str | None]:
    """
    Registers a new webhook URL for the authenticated client.
    Returns (webhook_record, error_message).
    """
    is_valid, err_msg = validate_webhook_url(url)
    if not is_valid:
        return None, err_msg

    valid_events = []
    if events and isinstance(events, list):
        for ev in events:
            if ev in SUPPORTED_EVENTS:
                valid_events.append(ev)
    if not valid_events:
        valid_events = ['analysis.completed']

    webhooks = _load_webhooks()
    webhook_id = f"wh_{uuid.uuid4().hex[:8]}"
    secret = f"whsec_{secrets.token_hex(24)}"
    now_iso = datetime.now(timezone.utc).isoformat()

    webhook_record = {
        "id": webhook_id,
        "client_name": client_name,
        "url": url.strip(),
        "events": valid_events,
        "secret": secret,
        "created_at": now_iso
    }

    webhooks[webhook_id] = webhook_record
    _save_webhooks(webhooks)

    logger.info(f"Registered webhook {webhook_id} for client '{client_name}'")
    return webhook_record, None

def list_webhooks(client_name: str) -> list[dict]:
    """
    Returns registered webhooks belonging to the authenticated client.
    Masks the secret key for security.
    """
    webhooks = _load_webhooks()
    client_hooks = []
    for wh in webhooks.values():
        if wh.get('client_name') == client_name:
            wh_copy = wh.copy()
            # Mask secret in listings
            raw_sec = wh_copy.get('secret', '')
            wh_copy['secret'] = (raw_sec[:8] + '****************') if len(raw_sec) >= 8 else '********'
            client_hooks.append(wh_copy)
    return client_hooks

def delete_webhook(client_name: str, webhook_id: str) -> tuple[bool, bool]:
    """
    Deletes a webhook if it belongs to client_name.
    Returns (deleted: bool, found: bool).
    If found is False, webhook does not exist or belongs to another client.
    """
    webhooks = _load_webhooks()
    if webhook_id in webhooks:
        if webhooks[webhook_id].get('client_name') == client_name:
            del webhooks[webhook_id]
            _save_webhooks(webhooks)
            logger.info(f"Deleted webhook {webhook_id} for client '{client_name}'")
            return True, True
        else:
            # Belongs to another client - return False, False (404 for isolation)
            return False, False
    return False, False

def deliver_single_webhook(wh: dict, event_name: str, payload_bytes: bytes) -> dict:
    """
    Delivers webhook with 5s timeout and one retry on failure.
    Headers: Content-Type, X-Webhook-Signature, X-Webhook-Event, X-Webhook-Id.
    """
    url = wh['url']
    secret = wh.get('secret', '')
    signature = generate_signature(secret, payload_bytes)

    headers = {
        "Content-Type": "application/json",
        "X-Webhook-Signature": f"sha256={signature}",
        "X-Webhook-Event": event_name,
        "X-Webhook-Id": wh['id'],
        "User-Agent": "CodeOptimiser-Webhook/1.0"
    }

    attempts = 2  # 1 initial + 1 retry
    last_status = None
    last_error = None

    for attempt in range(1, attempts + 1):
        try:
            resp = requests.post(url, data=payload_bytes, headers=headers, timeout=5.0)
            last_status = resp.status_code
            if 200 <= resp.status_code < 300:
                return {
                    "webhook_id": wh['id'],
                    "url": url,
                    "status": "delivered",
                    "http_code": resp.status_code,
                    "success": True
                }
            else:
                last_error = f"HTTP {resp.status_code}"
        except Exception as e:
            last_error = str(e)

        if attempt < attempts:
            logger.info(f"Retrying webhook delivery to {wh['id']} ({attempt}/{attempts})...")

    logger.warning(f"Webhook delivery failed for {wh['id']}: {last_error}")
    return {
        "webhook_id": wh['id'],
        "url": url,
        "status": "failed",
        "http_code": last_status,
        "error": last_error,
        "success": False
    }

def dispatch_webhook_event(event_name: str, data: dict, client_name: str = None) -> list[dict]:
    """
    Dispatches event to matching webhooks.
    Payload format:
    {"event": event_name, "event_id": "...", "timestamp": "...", "data": data}
    """
    webhooks = _load_webhooks()
    deliveries = []

    targets = []
    for wh in webhooks.values():
        if client_name and wh.get('client_name') != client_name:
            continue
        if event_name in wh.get('events', []):
            targets.append(wh)

    if not targets:
        return deliveries

    event_id = f"evt_{uuid.uuid4().hex[:8]}"
    timestamp = datetime.now(timezone.utc).isoformat()

    payload_dict = {
        "event": event_name,
        "event_id": event_id,
        "timestamp": timestamp,
        "data": data
    }
    payload_bytes = json.dumps(payload_dict).encode('utf-8')

    for wh in targets:
        res = deliver_single_webhook(wh, event_name, payload_bytes)
        deliveries.append(res)

    return deliveries
