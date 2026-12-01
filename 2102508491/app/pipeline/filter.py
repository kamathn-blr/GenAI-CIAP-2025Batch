import re
from typing import List, Tuple
from app.models.schemas import UnifiedMessage

# Keywords in English and Latin-script Hindi / Hinglish (PDF Section 8.2)
KEYWORDS = [
    # English
    "due", "deadline", "submit", "submission", "last date", "by", "before",
    "meeting", "exam", "test", "quiz", "assignment", "extended", "postponed",
    "rescheduled", "cancelled", "canceled", "tomorrow", "tonight", "next week",
    "presentation", "standup", "sync", "demo", "project", "homework", "lab",
    "viva", "final date", "deliverable", "schedule", "interview", "call",
    # Hindi / Hinglish
    "kal", "parso", "tak", "jama karo", "jama karni", "dena hai", "bhejna",
    "submission hai", "paper hai", "exam hai", "last tareekh", "tarikh",
    "baithak", "taal diya", "badha diya"
]

# Common date & time pattern regexes
DATE_TIME_PATTERNS = [
    # e.g. 12/12, 12/12/2026, 12-12-2026
    r"\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b",
    # e.g. 12th Dec, 12 December, Dec 12
    r"\b\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b",
    r"\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?\b",
    # Weekdays: Monday, next Friday
    r"\b(?:next\s+)?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b",
    # Times: 5pm, 5:30 pm, 17:00, 11am
    r"\b\d{1,2}(?::\d{2})?\s*(?:am|pm|AM|PM)\b",
    r"\b(?:[01]?\d|2[0-3]):[0-5]\d\b",
    # Relative deadline expressions (with context)
    r"\b(?:by\s+(?:today|tonight|tomorrow)|due\s+(?:today|tonight|tomorrow)|tomorrow\s+\d{1,2}|tonight\s+\d{1,2}|eod|cob|end of day|end of week|in \d+\s*(?:days?|hours?|weeks?))\b"
]

COMPILED_PATTERNS = [re.compile(p, re.IGNORECASE) for p in DATE_TIME_PATTERNS]

def check_keyword_match(text: str) -> List[str]:
    """Find matching deadline keywords in text."""
    lower = text.lower()
    matches = []
    for kw in KEYWORDS:
        # Match whole word or phrase
        pattern = r"\b" + re.escape(kw) + r"\b"
        if re.search(pattern, lower):
            matches.append(kw)
    return matches

def check_date_pattern_match(text: str) -> List[str]:
    """Find matching date/time regex patterns in text."""
    matches = []
    for pat in COMPILED_PATTERNS:
        found = pat.findall(text)
        if found:
            matches.extend(found[:3])
    return matches

def should_process_message(msg: UnifiedMessage) -> Tuple[bool, str]:
    """
    Cheap filter before calling LLM (PDF Section 8.2).
    Returns (pass_filter, reason).
    Tuned for high recall: never drop real deadlines.
    """
    # 1. Any message with attachments automatically passes
    if msg.attachments and len(msg.attachments) > 0:
        return True, "Has attachment (auto-pass)"

    text = msg.text or ""
    if not text.strip():
        return False, "Empty message"

    # 2. Check keywords
    kw_matches = check_keyword_match(text)
    # 3. Check date/time patterns
    date_matches = check_date_pattern_match(text)

    if kw_matches or date_matches:
        reason = f"Passed: keywords={kw_matches[:3]}, dates={date_matches[:3]}"
        return True, reason

    return False, "Chit-chat / No deadline indicator detected"
