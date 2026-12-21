import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BASE_DIR / ".env")

class Settings(BaseModel):
    APP_NAME: str = "Universal Deadline Agent"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    
    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'deadline_agent.db'}")
    
    # Security
    SECRET_KEY: str = os.getenv("SECRET_KEY", "uda-super-secret-key-32-chars-long-abc")
    ENCRYPTION_KEY: str = os.getenv("ENCRYPTION_KEY", "uda-encryption-secret-key-32b!")
    
    # User defaults
    DEFAULT_TIMEZONE: str = os.getenv("DEFAULT_TIMEZONE", "Asia/Kolkata")
    DEFAULT_LOCALE: str = os.getenv("DEFAULT_LOCALE", "en_IN")
    DEFAULT_MODE: str = os.getenv("DEFAULT_MODE", "autopilot")  # 100% automated by default
    QUIET_HOURS_START: str = os.getenv("QUIET_HOURS_START", "22:00")
    QUIET_HOURS_END: str = os.getenv("QUIET_HOURS_END", "08:00")
    
    # LLM Settings
    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "auto")  # auto | gemini | anthropic | mock
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    LLM_MODEL: str = os.getenv("LLM_MODEL", "gemini-3.5-flash-lite")
    LLM_TEMPERATURE: float = float(os.getenv("LLM_TEMPERATURE", "0.1"))
    
    # Confidence thresholds
    AUTO_ADD_THRESHOLD: float = 0.85
    ASK_USER_THRESHOLD: float = 0.50
    
    # Telegram Bot
    TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "")
    TELEGRAM_WEBHOOK_SECRET: str = os.getenv("TELEGRAM_WEBHOOK_SECRET", "telegram-secret-token")
    TELEGRAM_CHAT_ID: str = os.getenv("TELEGRAM_CHAT_ID", "")
    
    # Google Calendar OAuth2
    GOOGLE_CLIENT_ID: str = os.getenv("GOOGLE_CLIENT_ID", "")
    GOOGLE_CLIENT_SECRET: str = os.getenv("GOOGLE_CLIENT_SECRET", "")
    GOOGLE_REFRESH_TOKEN: str = os.getenv("GOOGLE_REFRESH_TOKEN", "")
    GOOGLE_CALENDAR_ID: str = os.getenv("GOOGLE_CALENDAR_ID", "primary")
    
    # Email / SMTP & Gmail IMAP
    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    GMAIL_IMAP_USER: str = os.getenv("GMAIL_IMAP_USER", "")
    GMAIL_IMAP_APP_PASSWORD: str = os.getenv("GMAIL_IMAP_APP_PASSWORD", "")

    # Queue & Worker Settings
    MAX_QUEUE_RETRIES: int = int(os.getenv("MAX_QUEUE_RETRIES", "3"))
    
    # Storage
    STORAGE_DIR: str = os.getenv("STORAGE_DIR", str(BASE_DIR / "storage"))

settings = Settings()
