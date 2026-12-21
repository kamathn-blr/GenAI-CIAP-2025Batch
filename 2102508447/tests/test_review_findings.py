"""Regression tests for defects found by the independent final review."""
import json
from datetime import date, datetime, timedelta, timezone

import pytest
from sqlalchemy import func, select

from app.coach.agent import run_turn
from app.coach.verify import find_ungrounded
from app.deps import get_llm
from app.llm.base import LLMReply, ToolCall
from app.main import app
from app.models import Budget, Expense, LoginAttempt, Message, User
from app.periods import today_for
from app.services import account, expenses, profile
from app.services.importer import build_preview, commit_import, parse_statement
from tests.fakes import FakeLLM
from tests.helpers import sign_up

OK = json.dumps({"results": [{"i": 0, "category": "Dining", "kind": "want", "reason": "r"},
                             {"i": 1, "category": "Dining", "kind": "want", "reason": "r"}]})


def user(db, email="a@example.com"):
    u = User(email=email, password_hash="x")
    db.add(u)
    db.commit()
    return u


# ---- 6: deleting an account must not wipe other people's login lockouts via LIKE wildcards
def test_deleting_a_percent_account_leaves_other_users_lockouts_alone(db):
    victim_key = "victim@gmail.com|1.2.3.4"
    db.add(LoginAttempt(key=victim_key, at=datetime.now(timezone.utc).replace(tzinfo=None)))
    attacker = user(db, "%@gmail.com")
    db.commit()
    account.delete_user_data(db, attacker.id)
    assert db.scalar(select(func.count()).select_from(LoginAttempt).where(LoginAttempt.key == victim_key)) == 1


# ---- 10: a missing SECRET_KEY must not silently become a public default in production
def test_production_refuses_to_start_with_the_default_secret(monkeypatch):
    from app.config import get_settings
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("SECRET_KEY", raising=False)
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError):
            get_settings()
        monkeypatch.setenv("SECRET_KEY", "short")
        get_settings.cache_clear()
        with pytest.raises(RuntimeError):
            get_settings()
        monkeypatch.setenv("SECRET_KEY", "x" * 40)
        get_settings.cache_clear()
        assert get_settings().production is True
    finally:
        get_settings.cache_clear()


# ---- 8: bad month parameters are a clean error, and merely viewing a future month writes nothing
@pytest.mark.parametrize("path", ["/dashboard", "/history"])
@pytest.mark.parametrize("month", ["abc", "2026-13", "2026-00", "99999-01", "' OR 1=1", "2026-1"])
def test_bad_month_parameter_is_not_a_500(client, path, month):
    sign_up(client)
    assert client.get(path, params={"month": month}).status_code in (200, 400)


def test_viewing_a_future_month_does_not_create_a_budget_row(client, db):
    sign_up(client)
    client.post("/budget", data={"monthly_income": "1000", "total_limit": "500", "month_start_day": "1"})
    before = db.scalar(select(func.count()).select_from(Budget))
    assert client.get("/dashboard", params={"month": "2031-01"}).status_code == 200
    assert db.scalar(select(func.count()).select_from(Budget)) == before


# ---- 9: a failed budget save must not half-save the profile
def test_failed_budget_save_changes_nothing(client, db):
    sign_up(client)
    client.post("/budget", data={"monthly_income": "30000", "total_limit": "500", "month_start_day": "1"})
    r = client.post("/budget", data={"monthly_income": "80000", "total_limit": "500", "month_start_day": "1",
                                     "limit_Dining": "not-a-number"})
    assert r.status_code == 400
    assert profile.get_profile(db, db.scalars(select(User)).one().id).monthly_income_paise == 30000_00


# ---- 1: number formats the checker used to ignore
@pytest.mark.parametrize("reply", ["About 9,000 rupees on food.", "You spent 4500/- on food.",
                                   "Roughly 45 percent of it is gone.", "That is Rs 9000 so far.",
                                   "You have 12 days left to go."])
def test_common_number_formats_are_checked(reply):
    assert find_ungrounded(reply, [], "how am I doing?", {"this_period": {"spent": "₹100"}})


def test_numbers_in_those_formats_pass_when_grounded():
    ctx = {"this_period": {"spent": "₹9,000", "used_pct": 45.0, "days_left": 12}}
    assert find_ungrounded("About 9,000 rupees, 45 percent, 12 days left.", [], "hi", ctx) == []


# ---- 3: credit-card style files (purchases positive, payments negative) and an explicit direction
def test_credit_card_file_with_a_negative_payment_imports_the_purchases(db):
    u = user(db)
    raw = b"Date,Description,Amount\n05/11/2026,Zomato,1200\n06/11/2026,Uber,800\n07/11/2026,Card payment,-5000\n"
    p = parse_statement(raw)
    m = dict(p.suggested_mapping, direction="positive_is_spend")
    rows = build_preview(db, u.id, FakeLLM(OK), p, m)
    assert sorted(r.amount_paise for r in rows) == [80000, 120000]


def test_type_column_marks_credits(db):
    u = user(db)
    raw = b"Date,Description,Amount,Type\n05/11/2026,Zomato,300,Dr\n06/11/2026,Salary,50000,Cr\n"
    p = parse_statement(raw)
    rows = build_preview(db, u.id, FakeLLM(OK), p, p.suggested_mapping)
    assert [r.description for r in rows] == ["Zomato"]


# ---- 4: UPI reference numbers make two same-day, same-amount payments different transactions
def test_two_swiggy_payments_with_different_refs_are_not_duplicates(db):
    u = user(db)
    raw = b"Date,Description,Amount\n05/11/2026,UPI/4471/SWIGGY,-250\n05/11/2026,UPI/9902/SWIGGY,-250\n"
    p = parse_statement(raw)
    rows = build_preview(db, u.id, FakeLLM(OK, OK), p, p.suggested_mapping)
    assert [r.is_duplicate for r in rows] == [False, False]


def test_the_identical_row_twice_is_still_flagged(db):
    u = user(db)
    raw = b"Date,Description,Amount\n05/11/2026,UPI/4471/SWIGGY,-250\n05/11/2026,UPI/4471/SWIGGY,-250\n"
    p = parse_statement(raw)
    rows = build_preview(db, u.id, FakeLLM(OK), p, p.suggested_mapping)
    assert [r.is_duplicate for r in rows] == [False, True]


def test_commit_rejects_future_and_ancient_dates(db):
    u = user(db)
    p = parse_statement(b"Date,Description,Amount\n05/11/2026,Zomato,-300\n")
    row = build_preview(db, u.id, FakeLLM(OK), p, p.suggested_mapping)[0]
    row.date = date(2999, 1, 1)
    assert commit_import(db, u.id, [row]).rejected == 1
    row.date = date(1990, 1, 1)
    assert commit_import(db, u.id, [row]).rejected == 1


# ---- 5: other mutating tools are capped per message too
def test_mass_edits_in_one_message_are_capped(db):
    u = user(db)
    ids = [expenses.add_expense(db, u.id, amount_paise=10000, category="Dining", kind="want",
                                spent_on=date(2026, 11, 7), merchant=f"M{i}").id for i in range(6)]
    calls = [LLMReply(None, [ToolCall(f"c{i}", "update_expense", {"expense_id": x, "amount_text": "1"})]) for i, x in enumerate(ids)]
    run_turn(db, u, "list my expenses", FakeLLM(*calls, "done"), date(2026, 11, 7))
    changed = db.scalars(select(Expense).where(Expense.amount_paise == 100)).all()
    assert 0 < len(changed) <= 3


# ---- 7: one account cannot burn the shared model quota
def test_chat_has_a_per_user_hourly_cap(client, db):
    sign_up(client)
    uid = db.scalars(select(User)).one().id
    for i in range(30):
        db.add(Message(user_id=uid, role="user", content=f"m{i}"))
    db.commit()
    app.dependency_overrides[get_llm] = lambda: FakeLLM("ok")
    r = client.post("/chat/send", json={"text": "one more"})
    assert r.status_code == 429 and "hour" in r.json()["detail"].lower()


def test_other_users_messages_do_not_count_toward_my_cap(client, db):
    sign_up(client)
    other = user(db, "busy@example.com")
    for i in range(50):
        db.add(Message(user_id=other.id, role="user", content=f"m{i}"))
    db.commit()
    app.dependency_overrides[get_llm] = lambda: FakeLLM("ok")
    assert client.post("/chat/send", json={"text": "hello"}).status_code == 200


def test_login_limiter_uses_the_forwarded_address_only_in_production(monkeypatch):
    from starlette.requests import Request
    import app.routes.auth as auth

    def req(headers):
        return Request({"type": "http", "headers": [(k.encode(), v.encode()) for k, v in headers.items()],
                        "client": ("10.0.0.9", 1234)})

    class S:
        production = False
    monkeypatch.setattr(auth, "get_settings", lambda: S())
    assert auth._ip(req({"x-forwarded-for": "1.2.3.4, 10.0.0.1"})) == "10.0.0.9"   # not trusted in dev
    S.production = True
    assert auth._ip(req({"x-forwarded-for": "1.2.3.4, 10.0.0.1"})) == "1.2.3.4"
    assert auth._ip(req({})) == "10.0.0.9"


def test_import_reread_with_missing_mapping_fields_still_works(client):
    """A direct POST that omits optional mapping fields must not turn them into the text 'None'."""
    sign_up(client)
    app.dependency_overrides[get_llm] = lambda: FakeLLM(OK)
    csv_text = "Date,Description,Amount\n05/11/2026,Zomato,-300\n"
    r = client.post("/import/preview", data={"csv_text": csv_text, "map_date": "Date",
                                             "map_description": "Description", "map_amount": "Amount"})
    assert r.status_code == 200 and "Zomato" in r.text
