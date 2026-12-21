from typing import Dict, Any, List, Optional
import httpx

from app.connectors.base import BaseConnector
from app.models.schemas import UnifiedMessage
from app.pipeline.normalize import normalize_raw_event
from app.core.security import verify_telegram_secret
from app.core.config import settings
from app.core.logging import logger


class TelegramConnector(BaseConnector):
    type = "telegram"

    def __init__(self, bot_token: str = "", secret_token: str = ""):
        self.bot_token = bot_token or settings.TELEGRAM_BOT_TOKEN
        self.secret_token = secret_token or settings.TELEGRAM_WEBHOOK_SECRET

    def test_connection(self, token: Optional[str] = None) -> Dict[str, Any]:
        """Test real connectivity with Telegram Bot API (getMe)."""
        tok = token or self.bot_token
        if not tok:
            return {"ok": False, "error": "No bot token configured"}
        try:
            with httpx.Client(timeout=10.0) as client:
                res = client.get(f"https://api.telegram.org/bot{tok}/getMe")
                data = res.json()
                if data.get("ok"):
                    bot_info = data["result"]
                    return {
                        "ok": True,
                        "bot_name": bot_info.get("first_name"),
                        "bot_username": bot_info.get("username"),
                        "can_read_all_group_messages": bot_info.get("can_read_all_group_messages", False)
                    }
                return {"ok": False, "error": data.get("description", "Invalid bot token")}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def fetch_attachment(self, file_id: str, token: Optional[str] = None) -> Optional[bytes]:
        """Download an attached file (PDF, ICS, TXT) from Telegram Bot API (PDF Section 5.1 & 5.2)."""
        tok = token or self.bot_token
        if not tok or not file_id:
            return None
        try:
            with httpx.Client(timeout=15.0) as client:
                res = client.get(f"https://api.telegram.org/bot{tok}/getFile", params={"file_id": file_id})
                data = res.json()
                if not data.get("ok"):
                    return None
                file_path = data["result"].get("file_path")
                if not file_path:
                    return None
                dl = client.get(f"https://api.telegram.org/file/bot{tok}/{file_path}")
                if dl.status_code == 200:
                    return dl.content
        except Exception as e:
            logger.warning(f"[TelegramConnector] Failed to download attachment {file_id}: {e}")
        return None

    def poll(self, token: Optional[str] = None, offset: Optional[int] = None) -> tuple[List[Dict[str, Any]], Optional[int]]:
        """Poll updates from Telegram Bot API directly (PDF Section 5.1 & 5.3)."""
        tok = token or self.bot_token
        if not tok:
            return [], offset

        try:
            params: Dict[str, Any] = {"timeout": 2}
            if offset is not None:
                params["offset"] = offset

            with httpx.Client(timeout=10.0) as client:
                res = client.get(f"https://api.telegram.org/bot{tok}/getUpdates", params=params)
                if res.status_code == 200:
                    data = res.json()
                    if data.get("ok"):
                        updates = data.get("result", [])
                        next_offset = offset
                        if updates:
                            next_offset = updates[-1]["update_id"] + 1
                        return updates, next_offset
        except Exception as e:
            logger.debug(f"[TelegramConnector] Poll exception: {e}")
        return [], offset

    def handle_webhook(self, payload: Dict[str, Any], headers: Optional[Dict[str, str]] = None) -> List[Dict[str, Any]]:
        if headers and self.secret_token:
            sent_token = headers.get("x-telegram-bot-api-secret-token") or headers.get("X-Telegram-Bot-Api-Secret-Token")
            if sent_token and not verify_telegram_secret(sent_token, self.secret_token):
                return []

        if "message" in payload or "channel_post" in payload or "callback_query" in payload:
            return [payload]
        return [payload]

    def to_unified(self, raw: Dict[str, Any], user_id: str = "default-user") -> UnifiedMessage:
        return normalize_raw_event(
            source=self.type,
            raw_payload=raw,
            user_id=user_id,
            connector_id="telegram-default"
        )
