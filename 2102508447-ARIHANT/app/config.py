from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache


@dataclass(frozen=True)
class Settings:
    database_url: str
    secret_key: str
    llm_primary: str
    llm_fallback: str
    groq_api_key: str
    gemini_api_key: str
    groq_model: str
    gemini_model: str
    production: bool
    signup_code: str = ""
    gemini_api_keys: tuple[str, ...] = ()   # optional extra keys (GEMINI_API_KEYS, comma separated)
    groq_api_keys: tuple[str, ...] = ()     # optional extra keys (GROQ_API_KEYS, comma separated)
    # WhatsApp bot (Meta Cloud API). Off until the app secret and verify token are set.
    whatsapp_app_secret: str = ""
    whatsapp_verify_token: str = ""
    whatsapp_access_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_number: str = ""               # the bot's public number, digits only, for the wa.me link
    # Outgoing email (password-reset codes). Any SMTP service works (Gmail app password, Brevo, Resend...).
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""


DEFAULT_SECRET = "dev-only-change-me"


@lru_cache
def get_settings() -> Settings:
    env = os.environ.get
    settings = Settings(
        database_url=env("DATABASE_URL", "sqlite://"),
        secret_key=env("SECRET_KEY", "dev-only-change-me"),
        llm_primary=env("LLM_PRIMARY", "groq"),
        llm_fallback=env("LLM_FALLBACK", "gemini"),
        groq_api_key=env("GROQ_API_KEY", ""),
        gemini_api_key=env("GEMINI_API_KEY", ""),
        groq_model=env("GROQ_MODEL", ""),
        gemini_model=env("GEMINI_MODEL", ""),
        production=env("VERCEL", "") != "" or env("APP_ENV", "") == "production",
        signup_code=env("SIGNUP_CODE", ""),
        gemini_api_keys=tuple(k.strip() for k in env("GEMINI_API_KEYS", "").split(",") if k.strip()),
        groq_api_keys=tuple(k.strip() for k in env("GROQ_API_KEYS", "").split(",") if k.strip()),
        whatsapp_app_secret=env("WHATSAPP_APP_SECRET", ""),
        whatsapp_verify_token=env("WHATSAPP_VERIFY_TOKEN", ""),
        whatsapp_access_token=env("WHATSAPP_ACCESS_TOKEN", ""),
        whatsapp_phone_number_id=env("WHATSAPP_PHONE_NUMBER_ID", ""),
        smtp_host=env("SMTP_HOST", ""),
        smtp_port=int(env("SMTP_PORT", "587") or 587),
        smtp_user=env("SMTP_USER", ""),
        smtp_password=env("SMTP_PASSWORD", ""),
        smtp_from=env("SMTP_FROM", ""),
        whatsapp_number="".join(ch for ch in env("WHATSAPP_NUMBER", "") if ch.isdigit()),
    )
    if settings.production and (settings.secret_key == DEFAULT_SECRET or len(settings.secret_key) < 32):
        # a public default would let anyone forge a session cookie for any user id
        raise RuntimeError("SECRET_KEY must be set to a random value of at least 32 characters in production.")
    return settings
