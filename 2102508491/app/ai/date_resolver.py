import re
from datetime import datetime, timedelta
from typing import Optional, Tuple
from zoneinfo import ZoneInfo
import dateparser
from dateparser.search import search_dates

# Hindi / Hinglish relative day mappings
HINGLISH_MAPPINGS = {
    "aaj": "today",
    "kal": "tomorrow",
    "parso": "day after tomorrow",
    "sham": "evening 6pm",
    "shaam": "evening 6pm",
    "subah": "morning 9am",
    "dopahar": "afternoon 2pm",
    "raat": "night 9pm"
}

# False-positive tokens that dateparser.search_dates sometimes misreads as weekdays/months
STOPWORD_DATE_MATCHES = {
    "we", "me", "us", "he", "she", "it", "they", "you", "i",
    "in", "on", "at", "by", "to", "of", "for", "from", "with",
    "am", "pm", "a", "an", "the", "is", "are", "was", "be",
    "mar", "may", "sat", "sun", "mon", "tue", "wed", "thu", "fri"  # only ignore bare 2-3 letter words unless paired with digits/context
}

MONTH_NAMES_RE = re.compile(
    r"\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b",
    re.IGNORECASE
)
TIME_CUE_RE = re.compile(
    r"\b(?:\d{1,2}(?::\d{2})?\s*(?:am|pm)|eod|cob|evening|morning|night|\d{1,2}:\d{2})\b",
    re.IGNORECASE
)
YEAR_RE = re.compile(r"\b20\d{2}\b")


def preprocess_hinglish_dates(text: str) -> str:
    """Map common Hinglish temporal words to English for dateparser."""
    lower = text.lower()
    for h_word, eng_equiv in HINGLISH_MAPPINGS.items():
        lower = re.sub(rf"\b{h_word}\b", eng_equiv, lower)
    return lower


def _score_date_match(match_text: str, full_text: str) -> int:
    """Score a dateparser match by specificity and deadline context."""
    clean = match_text.strip().lower()
    if len(clean) <= 2 or clean in {"we", "me", "us", "in", "on", "at", "by", "to", "of", "for", "am", "pm", "it", "is"}:
        return -100

    score = 0
    if YEAR_RE.search(match_text):
        score += 50
    if MONTH_NAMES_RE.search(match_text) or re.search(r"\d{1,2}[/-]\d{1,2}", match_text):
        score += 40
    if TIME_CUE_RE.search(match_text):
        score += 30
    if any(w in clean for w in ("tomorrow", "today", "tonight", "next ", "day after")):
        score += 20

    # Boost if the match appears on a line mentioning deadline/due/submission
    for line in full_text.splitlines():
        if match_text in line and re.search(r"\b(?:deadline|due|submit|submission|last date|exam|quiz|meeting|standup)\b", line, re.IGNORECASE):
            score += 35
            break

    # Penalize past-tense discussion phrases like "As discussed on Monday"
    idx = full_text.find(match_text)
    if idx > 0:
        prefix = full_text[max(0, idx - 25):idx].lower()
        if any(p in prefix for p in ("discussed", "last ", "yesterday", "was ")):
            score -= 40

    return score


def resolve_relative_date(
    text: str,
    now: datetime,
    user_tz_str: str = "Asia/Kolkata"
) -> Tuple[Optional[datetime], bool, Optional[str]]:
    """
    Deterministic cross-check for relative and explicit dates (PDF Section 9.4).
    Returns (resolved_datetime, is_all_day, ambiguity_note).
    """
    try:
        tz = ZoneInfo(user_tz_str)
    except Exception:
        tz = ZoneInfo("UTC")

    if now.tzinfo is None:
        now = now.replace(tzinfo=tz)

    clean_text = preprocess_hinglish_dates(text)

    settings = {
        "RELATIVE_BASE": now.replace(tzinfo=None),
        "PREFER_DATES_FROM": "future",
        "TIMEZONE": user_tz_str,
        "RETURN_AS_TIMEZONE_AWARE": False,
        "DATE_ORDER": "DMY"
    }

    found_dates = search_dates(clean_text, settings=settings)
    parsed = None
    matched_substr = ""

    if found_dates:
        scored = [
            (_score_date_match(m_str, clean_text), m_str, m_dt)
            for m_str, m_dt in found_dates
        ]
        # Filter out invalid/stopword matches
        valid = [s for s in scored if s[0] > 0]
        if valid:
            valid.sort(key=lambda x: x[0], reverse=True)
            _, matched_substr, parsed = valid[0]

    if not parsed:
        # Only parse whole string if it's short (single phrase), not a multi-line essay
        if len(clean_text.splitlines()) <= 2 and len(clean_text) < 120:
            parsed = dateparser.parse(clean_text, settings=settings)
            matched_substr = clean_text

    if not parsed:
        return None, False, "Could not deterministically parse date"

    # Normalize timezone
    if parsed.tzinfo is not None:
        parsed_tz = parsed.astimezone(tz)
    else:
        parsed_tz = parsed.replace(tzinfo=tz)

    # Only roll forward 1 year if NO explicit year was given in the matched date
    has_explicit_year = bool(YEAR_RE.search(matched_substr or text))
    if not has_explicit_year and parsed_tz < (now - timedelta(days=1)):
        try:
            parsed_tz = parsed_tz.replace(year=parsed_tz.year + 1)
        except ValueError:
            pass

    has_time_cue = bool(TIME_CUE_RE.search(matched_substr or text))
    all_day = not has_time_cue

    if all_day:
        parsed_tz = parsed_tz.replace(hour=18, minute=0, second=0)

    return parsed_tz, all_day, None


def cross_check_extracted_date(
    llm_date_str: Optional[str],
    source_quote: str,
    now: datetime,
    user_tz_str: str = "Asia/Kolkata"
) -> Tuple[Optional[datetime], float, list[str]]:
    """
    Cross-checks LLM's resolved date with deterministic date parser.
    Returns (final_due_datetime, confidence_adjustment, list_of_ambiguities).
    """
    ambiguities = []
    confidence_factor = 1.0

    if not llm_date_str:
        det_date, all_day, note = resolve_relative_date(source_quote, now, user_tz_str)
        if det_date:
            ambiguities.append("Date resolved via deterministic parser (LLM missed date)")
            return det_date, 0.80, ambiguities
        return None, 0.5, ["No valid date found"]

    try:
        llm_dt = datetime.fromisoformat(llm_date_str)
    except Exception:
        ambiguities.append(f"Invalid ISO datetime from LLM: {llm_date_str}")
        return None, 0.4, ambiguities

    det_date, _, _ = resolve_relative_date(source_quote, now, user_tz_str)
    if det_date:
        diff_hours = abs((llm_dt.replace(tzinfo=None) - det_date.replace(tzinfo=None)).total_seconds()) / 3600.0
        if diff_hours > 36.0:
            ambiguities.append(f"Date discrepancy: model chose {llm_dt.strftime('%Y-%m-%d')} while rule parsed {det_date.strftime('%Y-%m-%d')}")
            confidence_factor = 0.70

    return llm_dt, confidence_factor, ambiguities
