import pytest
from datetime import datetime
from app.pipeline.filter import should_process_message
from app.pipeline.normalize import normalize_raw_event
from app.pipeline.files import parse_ics_calendar, extract_text_from_file
from app.pipeline.context import redact_sensitive_pii
from app.models.schemas import AttachmentSchema

def test_cheap_filter_keywords():
    msg = normalize_raw_event("telegram", {"message": {"text": "Submit the report by Friday 5pm"}})
    passed, reason = should_process_message(msg)
    assert passed is True
    assert "Passed:" in reason

def test_cheap_filter_chit_chat():
    msg = normalize_raw_event("telegram", {"message": {"text": "Hey what movie are we watching tonight?"}})
    # Filter rejects pure conversational chit-chat
    msg_chat = normalize_raw_event("telegram", {"message": {"text": "What is the capital of France?"}})
    passed, reason = should_process_message(msg_chat)
    assert passed is False

def test_attachment_auto_pass():
    msg = normalize_raw_event("telegram", {
        "message": {"text": "See attached file"},
        "attachments": [{"type": "pdf", "name": "syllabus.pdf"}]
    })
    passed, _ = should_process_message(msg)
    assert passed is True

def test_pii_redaction():
    raw_text = "Call me at +1 (555) 123-4567 or charge card 4111-2222-3333-4444"
    cleaned = redact_sensitive_pii(raw_text)
    assert "+1 (555) 123-4567" not in cleaned
    assert "[REDACTED_PHONE]" in cleaned
    assert "4111-2222-3333-4444" not in cleaned
    assert "[REDACTED_CARD]" in cleaned

def test_direct_ics_parse():
    sample_ics = """BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
SUMMARY:Sprint Review
DTSTART:20261201T100000Z
DTEND:20261201T110000Z
LOCATION:Conference Room B
DESCRIPTION:Sprint 42 demo
END:VEVENT
END:VCALENDAR"""
    event = parse_ics_calendar(sample_ics)
    assert event is not None
    assert event["title"] == "Sprint Review"
    assert event["location"] == "Conference Room B"
