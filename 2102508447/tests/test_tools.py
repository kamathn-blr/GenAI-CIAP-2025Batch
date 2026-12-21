import json
from datetime import date

from sqlalchemy import func, select

from app.coach import tools
from app.models import Expense, Override
from app.services import expenses, profile
from tests.fakes import FakeLLM
from app.llm.base import LLMError

TODAY = date(2026, 11, 7)


def verdict(category="Dining", kind="want"):
    return json.dumps({"category": category, "kind": kind, "confidence": 0.9, "reason": "ok"})


def run(db, uid, name, args, llm=None):
    return tools.execute_tool(db, uid, TODAY, llm or FakeLLM(), name, args)


def count(db):
    return db.scalar(select(func.count()).select_from(Expense))


def test_no_schema_exposes_user_id():
    def keys(node):
        if isinstance(node, dict):
            for k, v in node.items():
                yield k
                yield from keys(v)
        elif isinstance(node, list):
            for v in node:
                yield from keys(v)

    assert tools.TOOL_SCHEMAS
    for schema in tools.TOOL_SCHEMAS:
        assert "user_id" not in set(keys(schema)), schema["function"]["name"]


def test_every_schema_has_an_executor_and_vice_versa():
    names = {s["function"]["name"] for s in tools.TOOL_SCHEMAS}
    assert names == set(tools.EXECUTORS)


def test_user_id_in_arguments_is_ignored(db, make_user):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    expenses.add_expense(db, b.id, amount_paise=100, category="Other", kind="want", spent_on=TODAY)
    out = run(db, a.id, "list_expenses", {"user_id": b.id})
    assert out["count"] == 0


def test_log_expenses_partial_success_is_explicit(db, make_user):
    u = make_user()
    llm = FakeLLM(verdict("Dining"), verdict("Transport", "need"))
    out = run(db, u.id, "log_expenses", {"items": [
        {"description": "lunch with friends", "amount_text": "450"},
        {"description": "mystery", "amount_text": "0"},
        {"description": "auto to office", "amount_text": "rs 120"}]}, llm)
    assert [r["status"] for r in out["results"]] == ["saved", "rejected", "saved"]
    assert out["results"][1]["reason"]
    assert out["saved_count"] == 2 and count(db) == 2
    first = out["results"][0]
    assert first["amount"] == "₹450" and first["category"] == "Dining" and first["kind"] == "want"


def test_log_expenses_understands_k_notation(db, make_user):
    u = make_user()
    run(db, u.id, "log_expenses", {"items": [{"description": "headphones", "amount_text": "1.5k"}]},
        FakeLLM(verdict("Shopping")))
    assert db.scalars(select(Expense)).one().amount_paise == 150000


def test_absurd_missing_and_future_amounts_are_rejected(db, make_user):
    u = make_user()
    out = run(db, u.id, "log_expenses", {"items": [
        {"description": "car", "amount_text": "5 crore"},
        {"description": "no amount here", "amount_text": "lots"},
        {"description": "tomorrow", "amount_text": "100", "date": "2026-11-08"},
        {"description": "bad date", "amount_text": "100", "date": "yesterday"}]})
    assert [r["status"] for r in out["results"]] == ["rejected"] * 4
    assert count(db) == 0


def test_explicit_past_date_is_used(db, make_user):
    u = make_user()
    run(db, u.id, "log_expenses", {"items": [
        {"description": "dinner", "amount_text": "500", "date": "2026-11-01", "merchant": "Zomato"}]},
        FakeLLM(verdict()))
    e = db.scalars(select(Expense)).one()
    assert e.spent_on == date(2026, 11, 1) and e.merchant == "Zomato" and e.source == "chat"


def test_failed_classification_still_saves_and_asks_for_review(db, make_user):
    u = make_user()
    out = run(db, u.id, "log_expenses", {"items": [{"description": "thing", "amount_text": "99"}]},
              FakeLLM(LLMError("down")))
    r = out["results"][0]
    assert r["status"] == "saved" and r["needs_review"] is True and r["category"] == "Other"


def test_bad_items_shapes_are_errors(db, make_user):
    u = make_user()
    assert "error" in run(db, u.id, "log_expenses", {"items": "lunch 450"})
    assert "error" in run(db, u.id, "log_expenses", {"items": []})
    too_many = [{"description": "x", "amount_text": "1"}] * 21
    assert "error" in run(db, u.id, "log_expenses", {"items": too_many})


def test_get_month_summary_and_bad_month(db, make_user):
    u = make_user()
    profile.save_profile(db, u.id)
    assert run(db, u.id, "get_month_summary", {})["spent_paise"] == 0
    assert "error" in run(db, u.id, "get_month_summary", {"month": "2026-13"})
    assert "error" in run(db, u.id, "get_month_summary", {"month": "november"})


def test_update_delete_and_flag_regret(db, make_user):
    u = make_user()
    e = expenses.add_expense(db, u.id, amount_paise=1000, category="Shopping", kind="want",
                             spent_on=TODAY, merchant="Myntra")
    out = run(db, u.id, "update_expense", {"expense_id": e.id, "amount_text": "₹2,500"})
    assert out["expense"]["amount"] == "₹2,500"
    out = run(db, u.id, "flag_regret", {"expense_id": e.id})
    assert out["expense"]["kind"] == "regret"
    assert db.scalars(select(Override)).one().kind == "regret"
    assert run(db, u.id, "delete_expense", {"expense_id": e.id})["deleted"] is True
    assert "error" in run(db, u.id, "delete_expense", {"expense_id": e.id})


def test_other_users_expense_cannot_be_changed(db, make_user):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    e = expenses.add_expense(db, b.id, amount_paise=1000, category="Other", kind="want", spent_on=TODAY)
    assert "error" in run(db, a.id, "update_expense", {"expense_id": e.id, "kind": "need"})
    assert "error" in run(db, a.id, "flag_regret", {"expense_id": e.id})
    assert "error" in run(db, a.id, "delete_expense", {"expense_id": e.id})
    assert db.get(Expense, e.id).kind == "want"


def test_set_budget_by_text_and_validation(db, make_user):
    u = make_user()
    out = run(db, u.id, "set_budget", {"total_amount_text": "30k",
                                       "category_limits": {"Dining": "5,000"}})
    assert out["budget"]["total"] == "₹30,000" and out["budget"]["limits"]["Dining"] == "₹5,000"
    assert "error" in run(db, u.id, "set_budget", {"total_amount_text": "30000",
                                                    "category_limits": {"Pizza": "10"}})
    assert "error" in run(db, u.id, "set_budget", {"total_amount_text": "none"})


def test_get_profile_reports_missing(db, make_user):
    u = make_user()
    assert run(db, u.id, "get_profile", {})["profile"] is None
    profile.save_profile(db, u.id, monthly_income_paise=5000000, display_name="Asha")
    assert run(db, u.id, "get_profile", {})["profile"]["monthly_income"] == "₹50,000"


def test_unknown_tool_and_bad_arguments(db, make_user):
    u = make_user()
    assert run(db, u.id, "drop_database", {}) == {"error": "unknown_tool"}
    assert run(db, u.id, "list_expenses", {"_error": "invalid_json"}) == {"error": "invalid_arguments"}
