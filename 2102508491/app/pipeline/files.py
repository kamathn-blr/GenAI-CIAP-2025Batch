import hashlib
import os
import re
from typing import Optional, Tuple
from datetime import datetime

_EXTRACTED_CACHE = {}

def get_file_hash(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()

def parse_ics_calendar(content_str: str) -> Optional[dict]:
    """
    Parse an ICS / iCalendar invite directly without requiring AI (PDF Section 8.1).
    Extracts SUMMARY, DTSTART, DTEND, DESCRIPTION, LOCATION.
    """
    if "BEGIN:VEVENT" not in content_str:
        return None
    
    event = {}
    for line in content_str.splitlines():
        line = line.strip()
        if line.startswith("SUMMARY:"):
            event["title"] = line.split(":", 1)[1].strip()
        elif line.startswith("DESCRIPTION:"):
            event["description"] = line.split(":", 1)[1].strip()
        elif line.startswith("LOCATION:"):
            event["location"] = line.split(":", 1)[1].strip()
        elif line.startswith("DTSTART:"):
            raw_dt = line.split(":", 1)[1].strip()
            event["start_datetime"] = _parse_ics_date(raw_dt)
        elif line.startswith("DTEND:"):
            raw_dt = line.split(":", 1)[1].strip()
            event["due_datetime"] = _parse_ics_date(raw_dt)
            
    if "title" in event:
        event["action"] = "create"
        event["type"] = "event"
        event["confidence"] = 1.0
        event["source_quote"] = f"ICS file: {event['title']}"
        return event
    return None

def _parse_ics_date(dt_str: str) -> str:
    """Parse YYYYMMDDTHHMMSSZ or YYYYMMDD to ISO string."""
    clean = dt_str.replace("Z", "")
    try:
        if "T" in clean:
            dt = datetime.strptime(clean, "%Y%m%dT%H%M%S")
        else:
            dt = datetime.strptime(clean, "%Y%m%d")
        return dt.isoformat()
    except Exception:
        return dt_str

def extract_text_from_file(filename: str, content: bytes) -> Tuple[str, Optional[dict]]:
    """
    Extract text or structure from file. Returns (extracted_text, direct_ics_event_if_any).
    Caches extracted text by file hash.
    """
    file_hash = get_file_hash(content)
    if file_hash in _EXTRACTED_CACHE:
        return _EXTRACTED_CACHE[file_hash], None

    lower_name = filename.lower()
    text = ""
    direct_event = None

    if lower_name.endswith(".ics"):
        ics_text = content.decode("utf-8", errors="ignore")
        direct_event = parse_ics_calendar(ics_text)
        text = f"ICS Calendar Invite: {ics_text[:500]}"
    elif lower_name.endswith((".txt", ".md", ".csv")):
        text = content.decode("utf-8", errors="ignore")
    elif lower_name.endswith(".pdf"):
        # Basic text extraction from PDF stream or decode plain text embedded
        raw = content.decode("latin-1", errors="ignore")
        # Extract text objects if present
        extracted_chunks = re.findall(r"\((.*?)\)\s*Tj", raw)
        if extracted_chunks:
            text = " ".join(extracted_chunks)
        else:
            # Fallback simple sanitization
            text = f"[PDF Document: {filename}] " + "".join(c for c in raw if c.isprintable() and ord(c) < 128)[:1500]
    else:
        text = f"[Attached File: {filename}]"

    _EXTRACTED_CACHE[file_hash] = text
    return text, direct_event
