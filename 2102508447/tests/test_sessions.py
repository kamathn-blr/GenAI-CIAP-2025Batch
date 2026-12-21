"""Server-side sessions: real logout, per-device control, change password."""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import func, select

from app.models import User, UserSession
from app.security import COOKIE
from tests.helpers import sign_up


def rows(db):
    return db.scalars(select(UserSession)).all()


def other_client(client):
    from fastapi.testclient import TestClient
    return TestClient(client.app)


def login(c, email="a@example.com", password="correct-horse-1"):
    return c.post("/login", data={"email": email, "password": password}, follow_redirects=False)


# ---------------- the cookie is an opaque token backed by a row
def test_signup_creates_a_session_row_and_an_opaque_cookie(client, db):
    sign_up(client)
    token = client.cookies.get(COOKIE)
    assert len(rows(db)) == 1 and len(token) >= 40 and "." not in token      # not a signed uid
    assert token not in str(rows(db)[0].__dict__)                              # the raw token is never stored


def test_two_devices_have_two_independent_sessions(client, db):
    sign_up(client)
    phone = other_client(client)
    assert login(phone).status_code == 303
    assert len(rows(db)) == 2
    assert client.get("/dashboard").status_code == 200 and phone.get("/dashboard").status_code == 200


# ---------------- logout is real
def test_a_copied_cookie_stops_working_after_logout(client, db):
    sign_up(client)
    stolen = client.cookies.get(COOKIE)
    client.post("/logout")
    assert rows(db) == []
    attacker = other_client(client)
    attacker.cookies.set(COOKIE, stolen)
    assert attacker.get("/dashboard", follow_redirects=False).status_code == 303


def test_log_out_everywhere_ends_every_device(client, db):
    sign_up(client)
    phone = other_client(client)
    login(phone)
    r = client.post("/settings/sessions/revoke-all", follow_redirects=False)
    assert r.status_code == 303 and rows(db) == []
    assert phone.get("/dashboard", follow_redirects=False).status_code == 303


def test_revoke_others_keeps_this_device(client, db):
    sign_up(client)
    phone = other_client(client)
    login(phone)
    client.post("/settings/sessions/revoke-others")
    assert len(rows(db)) == 1
    assert client.get("/dashboard").status_code == 200
    assert phone.get("/dashboard", follow_redirects=False).status_code == 303


# ---------------- expiry, forgery, secrets
def test_expired_sessions_are_rejected_and_cleaned(client, db):
    sign_up(client)
    s = rows(db)[0]
    s.expires_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=1)
    db.commit()
    assert client.get("/dashboard", follow_redirects=False).status_code == 303


@pytest.mark.parametrize("token", ["", "x", "a" * 43, "../../etc", "' OR 1=1 --"])
def test_guessed_tokens_are_rejected(client, token):
    client.cookies.set(COOKIE, token)
    assert client.get("/dashboard", follow_redirects=False).status_code == 303


def test_changing_the_secret_invalidates_sessions(client, monkeypatch):
    from app.config import get_settings
    sign_up(client)
    monkeypatch.setenv("SECRET_KEY", "a-completely-different-secret-value")
    get_settings.cache_clear()
    try:
        assert client.get("/dashboard", follow_redirects=False).status_code == 303
    finally:
        monkeypatch.delenv("SECRET_KEY")
        get_settings.cache_clear()


def test_deleting_the_account_removes_its_sessions(client, db):
    sign_up(client)
    client.post("/settings/delete", data={"confirm": "DELETE"})
    assert rows(db) == []


def test_one_users_session_never_authenticates_another_user(client, db):
    sign_up(client, "a@example.com")
    sign_up(other := other_client(client), "b@example.com")
    assert client.get("/me").json()["email"] == "a@example.com"
    assert other.get("/me").json()["email"] == "b@example.com"


def test_activity_is_recorded_but_not_on_every_request(client, db):
    sign_up(client)
    s = rows(db)[0]
    first = s.last_seen_at
    client.get("/dashboard")
    db.refresh(s)
    assert s.last_seen_at == first            # throttled: no write on every page view
    s.last_seen_at = first - timedelta(hours=1)
    db.commit()
    client.get("/dashboard")
    db.refresh(s)
    assert s.last_seen_at > first - timedelta(minutes=1)


def test_settings_lists_devices_and_marks_this_one(client):
    sign_up(client)
    login(other_client(client))
    page = client.get("/settings").text
    assert "This device" in page and "Log out of all other devices" in page


# ---------------- change password
def test_change_password_success_revokes_other_devices_only(client, db):
    sign_up(client)
    phone = other_client(client)
    login(phone)
    r = client.post("/settings/password", data={"current": "correct-horse-1", "new": "brand-new-pass-2", "confirm": "brand-new-pass-2"},
                    follow_redirects=False)
    assert r.status_code == 303
    assert client.get("/dashboard").status_code == 200                        # this device stays signed in
    assert phone.get("/dashboard", follow_redirects=False).status_code == 303  # others are signed out
    client.post("/logout")
    assert login(client, password="correct-horse-1").status_code == 401
    assert login(client, password="brand-new-pass-2").status_code == 303


@pytest.mark.parametrize("data,fragment", [
    ({"current": "wrong-password-x", "new": "brand-new-pass-2", "confirm": "brand-new-pass-2"}, "current password"),
    ({"current": "correct-horse-1", "new": "short", "confirm": "short"}, "8 characters"),
    ({"current": "correct-horse-1", "new": "brand-new-pass-2", "confirm": "different-pass-3"}, "match"),
    ({"current": "correct-horse-1", "new": "x" * 300, "confirm": "x" * 300}, "too long"),
    ({"current": "correct-horse-1", "new": "correct-horse-1", "confirm": "correct-horse-1"}, "different"),
])
def test_change_password_rejections(client, db, data, fragment):
    sign_up(client)
    before = db.scalars(select(User)).one().password_hash
    r = client.post("/settings/password", data=data)
    assert r.status_code == 400 and fragment in r.text.lower()
    db.expire_all()
    assert db.scalars(select(User)).one().password_hash == before


def test_wrong_current_password_is_rate_limited(client):
    sign_up(client)
    bad = {"current": "nope-nope-nope", "new": "brand-new-pass-2", "confirm": "brand-new-pass-2"}
    codes = [client.post("/settings/password", data=bad).status_code for _ in range(8)]
    assert 429 in codes


def test_password_pages_require_login(client):
    assert client.post("/settings/password", data={}).status_code == 401
    assert client.post("/settings/sessions/revoke-all").status_code == 401
    assert client.post("/settings/sessions/revoke-others").status_code == 401


def test_signup_and_login_reject_absurdly_long_passwords(client):
    r = client.post("/signup", data={"email": "long@example.com", "password": "x" * 400})
    assert r.status_code == 400 and "too long" in r.text.lower()
    sign_up(client)
    client.post("/logout")
    assert login(client, password="x" * 400).status_code in (400, 401)


def test_device_times_are_shown_in_the_persons_own_timezone(client, db):
    from zoneinfo import ZoneInfo
    sign_up(client)
    s = rows(db)[0]
    seen = datetime.now(timezone.utc).replace(tzinfo=None, second=0, microsecond=0) - timedelta(minutes=3)
    s.last_seen_at = seen                                  # recent, so the page does not refresh it
    db.commit()
    ist = seen.replace(tzinfo=timezone.utc).astimezone(ZoneInfo("Asia/Kolkata")).strftime("%d %b, %H:%M")
    utc = seen.strftime("%d %b, %H:%M")
    page = client.get("/settings").text
    assert ist in page and "UTC" not in page
    assert ist != utc                                      # the two clocks really differ (5h30m)
