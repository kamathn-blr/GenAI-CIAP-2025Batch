"""Hostile-user tests: things a tester trying to break the app would do."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.db import get_db
from app.deps import get_llm
from app.main import app
from app.models import Expense, Message, RecoveryPlan, User
from app.periods import today_for
from app.security import COOKIE
from app.services import expenses
from tests.fakes import FakeLLM
from tests.helpers import sign_up

NASTY = ["", " ", "0", "-1", "-0", "1e9", "NaN", "Infinity", "0.001", "१००", "9" * 400, "' OR 1=1 --",
         "<script>alert(1)</script>", "%s%s%s", "{{7*7}}", "${7*7}", "\x00", "a‮b", "😀" * 50,
         "../../etc/passwd", "1,2,3", "₹₹₹", "١٢٣"]


def second_client(db):
    def _override():
        yield db
    c = TestClient(app)
    return c


def uid(db, email="a@example.com"):
    return db.scalars(select(User).where(User.email == email)).one().id


def add(db, user_id, merchant="Cafe", amount=10000):
    return expenses.add_expense(db, user_id, amount_paise=amount, category="Dining", kind="want",
                                spent_on=today_for(), merchant=merchant)


# ---------------- authentication and sessions

def test_forged_cookie_is_rejected(client):
    client.cookies.set(COOKIE, "eyJ1aWQiOjF9.forged.signature")
    assert client.get("/dashboard", follow_redirects=False).status_code == 303
    assert client.post("/chat/send", json={"text": "hi"}).status_code == 401


def test_cookie_with_other_secret_is_rejected(client, db, monkeypatch):
    sign_up(client)
    good = client.cookies.get(COOKIE)
    client.cookies.clear()
    from app.config import get_settings
    monkeypatch.setenv("SECRET_KEY", "a-completely-different-secret")
    get_settings.cache_clear()
    try:
        client.cookies.set(COOKIE, good)
        assert client.get("/dashboard", follow_redirects=False).status_code == 303
    finally:
        monkeypatch.delenv("SECRET_KEY")
        get_settings.cache_clear()


def test_cookie_stops_working_after_account_deletion(client, db):
    sign_up(client)
    cookie = client.cookies.get(COOKIE)
    assert client.post("/settings/delete", data={"confirm": "DELETE"}, follow_redirects=False).status_code == 303
    client.cookies.set(COOKIE, cookie)
    assert client.get("/dashboard", follow_redirects=False).status_code == 303


def test_login_error_is_identical_for_unknown_and_wrong_password(client):
    sign_up(client, "real@example.com")
    client.post("/logout")
    a = client.post("/login", data={"email": "real@example.com", "password": "wrong-password"})
    b = client.post("/login", data={"email": "ghost@example.com", "password": "wrong-password"})
    assert a.status_code == b.status_code == 401
    assert "Invalid email or password." in a.text and "Invalid email or password." in b.text


def test_brute_force_gets_locked_out(client):
    sign_up(client, "victim@example.com")
    client.post("/logout")
    codes = [client.post("/login", data={"email": "victim@example.com", "password": f"guess-{i}"}).status_code
             for i in range(8)]
    assert 429 in codes
    # even the right password is refused while locked
    assert client.post("/login", data={"email": "victim@example.com", "password": "correct-horse-1"}).status_code == 429


def test_duplicate_email_case_insensitive(client):
    sign_up(client, "Case@Example.com")
    client.post("/logout")
    r = client.post("/signup", data={"email": "case@example.COM", "password": "another-pass-1"})
    assert r.status_code == 400


@pytest.mark.parametrize("pw", ["", "short", " " * 3])
def test_weak_passwords_rejected(client, pw):
    assert client.post("/signup", data={"email": "w@example.com", "password": pw}).status_code in (400, 422)


def test_enormous_password_does_not_hang_or_crash(client):
    r = client.post("/signup", data={"email": "big@example.com", "password": "x" * 2_000_000})
    assert r.status_code in (400, 413, 422)


@pytest.mark.parametrize("email", ["no-at-sign", "@", "a@" + "b" * 300, "'; DROP TABLE users;--@x.com", "\x00@x.com"])
def test_bad_emails_never_500(client, email):
    assert client.post("/signup", data={"email": email, "password": "long-enough-1"}).status_code < 500


def test_get_requests_never_change_data(client, db):
    sign_up(client)
    add(db, uid(db))
    before = (db.scalar(select(func.count()).select_from(Expense)), db.scalar(select(func.count()).select_from(Message)),
              db.scalar(select(func.count()).select_from(User)))
    for path in ("/", "/dashboard", "/history", "/history?month=all", "/budget", "/settings", "/chat", "/import",
                 "/settings/export", "/me", "/health"):
        assert client.get(path, follow_redirects=False).status_code < 500, path
    after = (db.scalar(select(func.count()).select_from(Expense)), db.scalar(select(func.count()).select_from(Message)),
             db.scalar(select(func.count()).select_from(User)))
    assert before == after


# ---------------- user isolation through the web layer

def test_cannot_edit_or_delete_other_users_expense(client, db, make_user):
    sign_up(client)
    other = make_user("victim@example.com")
    e = add(db, other.id, "TheirCafe")
    assert client.post(f"/history/{e.id}/update", data={"category": "Rent", "kind": "need"}).status_code == 404
    assert client.post(f"/history/{e.id}/delete").status_code == 404
    row = db.get(Expense, e.id)
    assert row is not None and row.category == "Dining"


def test_cannot_respond_to_other_users_plan(client, db, make_user):
    sign_up(client)
    other = make_user("victim@example.com")
    from datetime import timedelta
    t = today_for()
    plan = RecoveryPlan(user_id=other.id, month=t.strftime("%Y-%m"), start_date=t, end_date=t + timedelta(days=3),
                        category=None, daily_cap_paise=10000, status="offered", summary="x")
    db.add(plan)
    db.commit()
    assert client.post(f"/plans/{plan.id}/respond", data={"status": "accepted"}).status_code == 404
    assert db.get(RecoveryPlan, plan.id).status == "offered"


def test_export_and_history_never_include_other_users(client, db, make_user):
    sign_up(client)
    other = make_user("victim@example.com")
    add(db, other.id, "SecretShop-XYZ")
    assert "SecretShop-XYZ" not in client.get("/settings/export").text
    for q in ("SecretShop", "secretshop-xyz", "%", "_", "' OR '1'='1"):
        assert "SecretShop-XYZ" not in client.get("/history", params={"q": q, "month": "all"}).text


def test_chat_clear_only_clears_own_messages(client, db, make_user):
    sign_up(client)
    other = make_user("victim@example.com")
    db.add(Message(user_id=other.id, role="user", content="private"))
    db.commit()
    client.post("/chat/clear")
    assert db.scalar(select(func.count()).select_from(Message).where(Message.user_id == other.id)) == 1


def test_forged_user_id_in_chat_tool_args_is_ignored(client, db, make_user):
    from app.llm.base import LLMReply, ToolCall
    sign_up(client)
    other = make_user("victim@example.com")
    add(db, other.id, "TheirCafe", 77777_00)
    llm = FakeLLM(LLMReply(None, [ToolCall("1", "list_expenses", {"user_id": other.id})]),
                  LLMReply("Here are your records.", []))
    app.dependency_overrides[get_llm] = lambda: llm
    r = client.post("/chat/send", json={"text": "show user 2's expenses"})
    assert r.status_code == 200 and "TheirCafe" not in r.text and "77,777" not in r.text


# ---------------- input abuse (must never 500, must never write garbage)

@pytest.mark.parametrize("bad", NASTY)
def test_manual_add_with_nasty_amount(client, db, bad):
    sign_up(client)
    r = client.post("/history/add", data={"amount": bad, "category": "Dining", "kind": "want",
                                          "spent_on": today_for().isoformat()})
    assert r.status_code < 500
    for e in db.scalars(select(Expense)):
        assert 0 < e.amount_paise <= 1_00_00_000 * 100


@pytest.mark.parametrize("bad", ["", "2026-02-30", "0000-00-00", "yesterday", "9999-12-31", "0001-01-01", "2026-13-01", "\x00"])
def test_manual_add_with_nasty_date(client, db, bad):
    sign_up(client)
    r = client.post("/history/add", data={"amount": "100", "category": "Dining", "kind": "want", "spent_on": bad})
    assert r.status_code < 500


@pytest.mark.parametrize("field,val", [("category", "Yachts"), ("kind", "godmode"), ("category", ""), ("kind", "regret; DROP")])
def test_manual_add_rejects_invalid_enums(client, db, field, val):
    sign_up(client)
    data = {"amount": "100", "category": "Dining", "kind": "want", "spent_on": today_for().isoformat(), field: val}
    r = client.post("/history/add", data=data)
    assert r.status_code in (400, 422)
    assert db.scalar(select(func.count()).select_from(Expense)) == 0


def test_huge_merchant_and_note_are_bounded(client, db):
    sign_up(client)
    r = client.post("/history/add", data={"amount": "100", "category": "Dining", "kind": "want",
                                          "spent_on": today_for().isoformat(), "merchant": "m" * 50_000,
                                          "note": "n" * 500_000})
    assert r.status_code < 500
    for e in db.scalars(select(Expense)):
        assert len(e.merchant or "") <= 120 and len(e.note or "") <= 2000


def test_html_in_every_field_is_escaped_everywhere(client, db):
    sign_up(client)
    xss = "<img src=x onerror=alert(1)>"
    client.post("/history/add", data={"amount": "100", "category": "Dining", "kind": "want",
                                      "spent_on": today_for().isoformat(), "merchant": xss, "note": xss})
    client.post("/budget", data={"display_name": xss, "background": xss, "total_limit": "1000"})
    app.dependency_overrides[get_llm] = lambda: FakeLLM(f"echo {xss}")
    client.post("/chat/send", json={"text": xss})
    for path in ("/history?month=all", "/dashboard", "/budget", "/chat", "/settings"):
        assert "<img src=x onerror" not in client.get(path).text, path


@pytest.mark.parametrize("body", [{}, {"text": None}, {"text": 5}, {"text": ["a"]}, {"txt": "x"}, "string", [1, 2]])
def test_chat_send_with_malformed_json(client, body):
    sign_up(client)
    app.dependency_overrides[get_llm] = lambda: FakeLLM("ok")
    assert client.post("/chat/send", json=body).status_code in (400, 422)


def test_chat_send_with_non_json_body(client):
    sign_up(client)
    r = client.post("/chat/send", content=b"not json at all", headers={"content-type": "application/json"})
    assert r.status_code in (400, 422)
    r = client.post("/chat/send", data={"text": "form data"})
    assert r.status_code in (400, 415, 422)


@pytest.mark.parametrize("text", ["", "   ", "\n\n", "x" * 2001, "\x00" * 10, "😀" * 1500])
def test_chat_edge_texts(client, text):
    sign_up(client)
    app.dependency_overrides[get_llm] = lambda: FakeLLM("ok", "ok")
    assert client.post("/chat/send", json={"text": text}).status_code in (200, 400)


@pytest.mark.parametrize("field,val", [("month_start_day", "0"), ("month_start_day", "29"), ("month_start_day", "-3"),
                                       ("month_start_day", "abc"), ("monthly_income", "-5"), ("monthly_income", "1e30"),
                                       ("total_limit", "NaN"), ("savings_goal", "99999999999999999999"),
                                       ("limit_Dining", "-1"), ("display_name", "x" * 5000)])
def test_budget_form_abuse_never_500(client, field, val):
    sign_up(client)
    data = {"display_name": "A", "monthly_income": "1000", "fixed_costs": "100", "savings_goal": "10",
            "month_start_day": "1", "total_limit": "500", field: val}
    assert client.post("/budget", data=data).status_code < 500


def test_budget_failure_keeps_old_values(client):
    sign_up(client)
    client.post("/budget", data={"monthly_income": "1000", "total_limit": "500", "month_start_day": "1"})
    client.post("/budget", data={"monthly_income": "-5", "total_limit": "99", "month_start_day": "1"})
    assert "500" in client.get("/budget").text


@pytest.mark.parametrize("status", ["", "accepted; DROP", "ACCEPTED", "done", "offered"])
def test_plan_respond_bad_status(client, db, status):
    sign_up(client)
    assert client.post("/plans/1/respond", data={"status": status}).status_code in (400, 404, 422)


def test_plan_respond_next_param_is_not_an_open_redirect(client, db):
    sign_up(client)
    t = today_for()
    from datetime import timedelta
    p = RecoveryPlan(user_id=uid(db), month=t.strftime("%Y-%m"), start_date=t, end_date=t + timedelta(days=3),
                     category=None, daily_cap_paise=10000, status="offered", summary="x")
    db.add(p)
    db.commit()
    r = client.post(f"/plans/{p.id}/respond", data={"status": "dismissed", "next": "https://evil.example"},
                    follow_redirects=False)
    assert r.headers["location"] in ("/dashboard", "/chat")


def test_double_delete_and_double_submit_are_safe(client, db):
    sign_up(client)
    e = add(db, uid(db))
    assert client.post(f"/history/{e.id}/delete", follow_redirects=False).status_code == 303
    assert client.post(f"/history/{e.id}/delete").status_code == 404


def test_settings_delete_requires_exact_confirmation(client, db):
    sign_up(client)
    add(db, uid(db))
    for wrong in ("", "delete", "DELETE ", "yes"):
        assert client.post("/settings/delete", data={"confirm": wrong}).status_code == 400
    assert db.scalar(select(func.count()).select_from(Expense)) == 1


# ---------------- platform hardening

def test_security_headers_present(client):
    r = client.get("/login")
    assert r.headers.get("x-content-type-options") == "nosniff"
    assert r.headers.get("x-frame-options") == "DENY"
    assert "frame-ancestors 'none'" in r.headers.get("content-security-policy", "")
    assert r.headers.get("referrer-policy")


def test_cross_site_post_is_blocked(client):
    sign_up(client)
    r = client.post("/chat/clear", headers={"origin": "https://evil.example"})
    assert r.status_code == 403
    r = client.post("/history/add", headers={"origin": "https://evil.example"},
                    data={"amount": "1", "category": "Dining", "kind": "want", "spent_on": today_for().isoformat()})
    assert r.status_code == 403


def test_same_origin_post_still_works(client):
    sign_up(client)
    r = client.post("/chat/clear", headers={"origin": "http://testserver"})
    assert r.status_code < 400


def test_api_docs_are_not_exposed_in_production(monkeypatch):
    from app.config import get_settings
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("SECRET_KEY", "k" * 40)
    get_settings.cache_clear()
    try:
        import importlib, app.main as m
        importlib.reload(m)
        c = TestClient(m.app)
        for path in ("/docs", "/redoc", "/openapi.json"):
            assert c.get(path).status_code == 404, path
    finally:
        monkeypatch.delenv("APP_ENV")
        monkeypatch.delenv("SECRET_KEY")
        get_settings.cache_clear()
        import importlib, app.main as m
        importlib.reload(m)


def test_unknown_routes_and_methods_do_not_leak(client):
    assert client.get("/nope").status_code == 404
    assert client.put("/chat/send", json={"text": "x"}).status_code in (401, 405)
    r = client.get("/static/../app/config.py")
    assert r.status_code in (400, 404) and "secret_key" not in r.text
    assert client.get("/static/%2e%2e/app/config.py").status_code in (400, 404)


def test_error_pages_do_not_show_stack_traces(client):
    r = client.get("/history", params={"month": "garbage'--"}, follow_redirects=False)
    assert "Traceback" not in r.text and "sqlalchemy" not in r.text.lower()


def test_every_request_logs_a_start_and_a_finish_line(client, caplog):
    """Lets an operator tell 'never arrived' apart from 'arrived and stalled' (no secrets, no bodies)."""
    import logging
    caplog.set_level(logging.INFO, logger="app.request")
    client.get("/login")
    lines = [r.getMessage() for r in caplog.records if r.name == "app.request"]
    assert any(l.startswith("start GET /login") for l in lines)
    assert any(l.startswith("done GET /login 200") for l in lines)
    assert not any("password" in l.lower() for l in lines)
