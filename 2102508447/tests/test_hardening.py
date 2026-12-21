"""Reviewer findings: caching, session lifetime, throwaway emails, login throttling, live logout."""
from datetime import timedelta

from sqlalchemy import select

from app.models import User, UserSession
from app.security import SESSION_DAYS, IDLE_HOURS, _now
from tests.helpers import sign_up
from tests.test_sessions import login, other_client


def test_signed_in_and_auth_pages_are_never_cached(client):
    assert "no-store" in client.get("/login").headers["cache-control"]
    sign_up(client)
    for path in ("/dashboard", "/me", "/settings"):
        r = client.get(path)
        assert "no-store" in r.headers["cache-control"], path


def test_static_files_stay_cacheable(client):
    assert "no-store" not in client.get("/static/app.css").headers.get("cache-control", "")


def test_idle_session_expires(client, db):
    sign_up(client)
    row = db.scalars(select(UserSession)).first()
    row.last_seen_at = _now() - timedelta(hours=IDLE_HOURS + 1)
    db.commit()
    assert client.get("/me", headers={"accept": "application/json"}).status_code == 401


def test_session_lifetime_is_short():
    assert SESSION_DAYS <= 7


def test_throwaway_email_domains_are_refused(client):
    for dom in ("mailinator.com", "yopmail.com", "guerrillamail.com", "10minutemail.com"):
        r = client.post("/signup", data={"email": f"x@{dom}", "password": "correct-horse-1"})
        assert r.status_code == 400, dom
    r = client.post("/signup", data={"email": "x@sub.mailinator.com", "password": "correct-horse-1"})
    assert r.status_code == 400


def test_one_address_cannot_guess_across_many_accounts(client):
    codes = [client.post("/login", data={"email": f"u{i}@example.com", "password": "nope-nope-1"}).status_code
             for i in range(25)]
    assert codes[0] == 401 and 429 in codes


def test_one_account_is_protected_from_many_addresses(client, monkeypatch):
    import app.routes.auth as a
    sign_up(client, "v@example.com")
    c = other_client(client)
    codes = []
    for i in range(14):
        monkeypatch.setattr(a, "_ip", lambda r, i=i: f"10.0.0.{i}")
        codes.append(c.post("/login", data={"email": "v@example.com", "password": "bad-bad-bad1"}).status_code)
    assert 429 in codes


def test_ping_reports_session_state(client):
    assert client.get("/session/ping").status_code == 401
    sign_up(client)
    assert client.get("/session/ping").status_code == 204


def test_deleting_the_account_signs_every_device_out(client, db):
    sign_up(client)
    second = other_client(client)
    assert login(second).status_code == 303
    assert second.get("/session/ping").status_code == 204
    from app.services import account
    account.delete_user_data(db, db.scalars(select(User)).first().id)
    assert second.get("/session/ping").status_code == 401
    assert client.get("/session/ping").status_code == 401
    assert not db.scalars(select(UserSession)).all()
