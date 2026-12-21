import re
from datetime import datetime, timezone

EMAIL_REGEX = r"^[\w\.-]+@[\w\.-]+\.\w+$"

def is_valid_email(email: str) -> bool:
    if not email or not isinstance(email, str):
        return False
    return bool(re.match(EMAIL_REGEX, email.strip()))

def normalize_utc(dt: datetime) -> datetime:
    """Normalize datetime to UTC naive datetime for uniform DB storage and comparison."""
    if dt is None:
        return None
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt

def parse_iso_datetime(date_str: str):
    if not date_str:
        return None
    try:
        clean_str = str(date_str).strip()
        if "T" in clean_str:
            clean_str = clean_str.replace("Z", "+00:00")
            dt = datetime.fromisoformat(clean_str)
        else:
            dt = datetime.strptime(clean_str, "%Y-%m-%d")
        return normalize_utc(dt)
    except Exception:
        return None
