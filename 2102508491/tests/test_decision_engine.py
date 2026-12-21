import pytest
from datetime import datetime, timedelta
from app.models.database import SessionLocal, init_db
from app.models.entities import User, TaskModel
from app.models.schemas import UnifiedMessage, ChannelInfo, SenderInfo, ExtractedItem
from app.decision.engine import DecisionEngine
from app.decision.dedupe import compute_dedupe_hash, token_similarity

@pytest.fixture
def db():
    init_db()
    session = SessionLocal()
    yield session
    session.close()

def test_dedupe_hash_calculation():
    h1 = compute_dedupe_hash("c1", "Submit CS101 Project Report", "2026-12-04T17:00:00")
    h2 = compute_dedupe_hash("c1", "Please submit the CS101 project report", "2026-12-04T17:00:00")
    assert h1 == h2  # Stop words stripped, normalized title matches

def test_token_similarity():
    sim = token_similarity("CS Project Final Report", "Final Report for CS Project")
    assert sim > 0.70

def test_autopilot_vs_ask_first_policy(db):
    user = db.query(User).filter_by(id="default-user").first()
    engine = DecisionEngine()

    msg = UnifiedMessage(
        id="t-msg-1",
        user_id=user.id,
        connector_id="conn-1",
        source="telegram",
        channel=ChannelInfo(id="c_test", name="Class"),
        sender=SenderInfo(id="s1", name="Prof"),
        timestamp=datetime.utcnow(),
        text="Submit assignment by tomorrow"
    )

    item = ExtractedItem(
        action="create",
        type="deadline",
        title="Test Assignment",
        due_datetime="2026-12-10T18:00:00",
        confidence=0.92,
        source_quote="Submit assignment by tomorrow"
    )

    # 1. When in ask_first mode
    user.mode = "ask_first"
    db.commit()
    res_ask = engine.process_item(db, item, msg, user)
    assert res_ask.action == "ask_user"

    # 2. When in autopilot mode (future date)
    user.mode = "autopilot"
    db.commit()
    res_auto = engine.process_item(db, item, msg, user)
    assert res_auto.action == "auto_add"


def test_expired_past_deadline_is_ignored(db):
    user = db.query(User).filter_by(id="default-user").first()
    user.mode = "autopilot"
    db.commit()
    engine = DecisionEngine()

    msg = UnifiedMessage(
        id="t-msg-expired",
        user_id=user.id,
        connector_id="conn-1",
        source="telegram",
        channel=ChannelInfo(id="c_test", name="Class"),
        sender=SenderInfo(id="s1", name="Prof"),
        timestamp=datetime.utcnow(),
        text="Submission Deadline: 04 November 2026, 2:00 PM IST"
    )

    from zoneinfo import ZoneInfo
    tz = ZoneInfo(user.timezone or "Asia/Kolkata")
    past_due = (datetime.now(tz) - timedelta(days=20)).replace(tzinfo=None).isoformat()
    item = ExtractedItem(
        action="create",
        type="deadline",
        title="Expired Workshop Application",
        due_datetime=past_due,
        confidence=0.95,
        source_quote="Submission Deadline: 04 November 2026, 2:00 PM IST"
    )

    res = engine.process_item(db, item, msg, user)
    assert res.action == "ignore"
    assert "already passed" in res.reason.lower()


def test_same_day_past_time_is_ignored(db):
    user = db.query(User).filter_by(id="default-user").first()
    user.mode = "autopilot"
    db.commit()
    engine = DecisionEngine()

    msg = UnifiedMessage(
        id="t-msg-past-5min",
        user_id=user.id,
        connector_id="conn-1",
        source="telegram",
        channel=ChannelInfo(id="c_test", name="Class"),
        sender=SenderInfo(id="s1", name="User"),
        timestamp=datetime.utcnow(),
        text="Submit test form today at 4:32 PM"
    )

    from zoneinfo import ZoneInfo
    tz = ZoneInfo(user.timezone or "Asia/Kolkata")
    past_5_mins = (datetime.now(tz) - timedelta(minutes=5)).replace(tzinfo=None).isoformat()
    item = ExtractedItem(
        action="create",
        type="deadline",
        title="Submit test form",
        due_datetime=past_5_mins,
        all_day=False,
        confidence=0.95,
        source_quote="Submit test form today at 4:32 PM"
    )

    res = engine.process_item(db, item, msg, user)
    assert res.action == "ignore"
    assert "already passed" in res.reason.lower()
