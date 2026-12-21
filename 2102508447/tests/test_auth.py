from sqlalchemy import select

from app.models import User

PW = "correct-horse-1"


def signup(client, email="a@example.com", password=PW):
    return client.post("/signup", data={"email": email, "password": password},
                       follow_redirects=False)


def login(client, email="a@example.com", password=PW):
    return client.post("/login", data={"email": email, "password": password},
                       follow_redirects=False)


def test_signup_creates_user_and_logs_in(client, db):
    r = signup(client)
    assert r.status_code == 303
    assert client.get("/me").json()["email"] == "a@example.com"
    assert db.scalars(select(User)).one().email == "a@example.com"


def test_duplicate_email_rejected_case_insensitively(client):
    signup(client, "Dup@Example.com")
    r = signup(client, "dup@example.com")
    assert r.status_code == 400


def test_short_password_rejected(client):
    assert signup(client, password="short").status_code == 400


def test_password_is_hashed_with_argon2(client, db):
    signup(client)
    stored = db.scalars(select(User)).one().password_hash
    assert stored != PW and stored.startswith("$argon2")


def test_wrong_password_gives_generic_401(client):
    signup(client)
    client.cookies.clear()
    r = login(client, password="wrong-password")
    assert r.status_code == 401
    assert "Invalid email or password" in r.text
    assert login(client, email="nobody@example.com").status_code == 401


def test_sixth_bad_attempt_is_rate_limited_even_with_right_password(client):
    signup(client)
    client.cookies.clear()
    for _ in range(5):
        assert login(client, password="wrong-password").status_code == 401
    assert login(client, password="wrong-password").status_code == 429
    assert login(client).status_code == 429


def test_successful_login_after_logout(client):
    signup(client)
    client.post("/logout", follow_redirects=False)
    assert client.get("/me", follow_redirects=False).status_code == 303
    assert login(client).status_code == 303
    assert client.get("/me").status_code == 200


def test_anonymous_page_request_redirects_to_login(client):
    r = client.get("/me", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/login"


def test_anonymous_json_request_gets_401(client):
    r = client.get("/me", headers={"accept": "application/json"})
    assert r.status_code == 401


def test_tampered_cookie_is_rejected(client):
    signup(client)
    client.cookies.set("session", "tampered.value.here")
    assert client.get("/me", follow_redirects=False).status_code == 303


def test_session_cookie_is_httponly_and_samesite(client):
    r = signup(client)
    header = r.headers["set-cookie"].lower()
    assert "httponly" in header and "samesite=lax" in header


def test_signup_requires_invite_code_when_configured(client, monkeypatch):
    from app.config import get_settings

    monkeypatch.setenv("SIGNUP_CODE", "open-sesame")
    get_settings.cache_clear()
    try:
        assert "invite code" in client.get("/signup").text.lower()
        no_code = client.post("/signup", data={"email": "a@example.com", "password": PW})
        assert no_code.status_code == 400
        wrong = client.post("/signup", data={"email": "a@example.com", "password": PW,
                                             "invite_code": "nope"})
        assert wrong.status_code == 400
        ok = client.post("/signup", data={"email": "a@example.com", "password": PW,
                                          "invite_code": "open-sesame"}, follow_redirects=False)
        assert ok.status_code == 303
    finally:
        monkeypatch.delenv("SIGNUP_CODE")
        get_settings.cache_clear()


def test_signup_needs_no_code_when_not_configured(client):
    assert "invite code" not in client.get("/signup").text.lower()


import pytest


@pytest.mark.parametrize("bad", ["a b@example.com", "a@exa mple.com", "a@@example.com", "a@example", "@example.com",
                                 "a@.com", "a\tb@example.com", "<x>@example.com", "a,b@example.com"])
def test_signup_rejects_malformed_emails(client, bad):
    assert signup(client, bad).status_code == 400


def test_signup_still_accepts_plus_addresses(client):
    assert signup(client, "name+tag@example.co.in").status_code == 303
