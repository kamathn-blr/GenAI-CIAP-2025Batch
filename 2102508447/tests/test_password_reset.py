"""Forgot password: a 6-digit code sent by email, single use, expiring, attempt-limited."""
import dataclasses
import re
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.config import get_settings
from app.models import PasswordReset, User, UserSession
from app.services import mailer, pwreset
from tests.test_auth import PW, login, signup

NEW = "a-brand-new-pass-9"


@pytest.fixture(autouse=True)
def smtp_on(monkeypatch):
    cfg = dataclasses.replace(get_settings(), smtp_host="smtp.example.org", smtp_user="bot@example.org",
                              smtp_password="x", smtp_from="Expense Coach <bot@example.org>")
    monkeypatch.setattr(mailer, "get_settings", lambda: cfg)
    sent = []
    monkeypatch.setattr(mailer, "_deliver", lambda to, subject, body: sent.append((to, subject, body)))
    return sent


def code_from(sent):
    return re.search(r"\b(\d{6})\b", sent[-1][2]).group(1)


def ask(client, email="a@example.com"):
    return client.post("/forgot", data={"email": email})


def confirm(client, code, email="a@example.com", new=NEW, again=None):
    return client.post("/forgot/verify", data={"email": email, "code": code, "new": new,
                                                "confirm": new if again is None else again},
                       follow_redirects=False)


def test_login_page_links_to_forgot_password(client):
    assert "/forgot" in client.get("/login").text


def test_a_code_is_emailed_to_a_known_address(client, db, smtp_on):
    signup(client)
    client.cookies.clear()
    r = ask(client)
    assert r.status_code == 200
    assert len(smtp_on) == 1 and smtp_on[0][0] == "a@example.com"
    assert re.search(r"\b\d{6}\b", smtp_on[0][2])


def test_unknown_address_looks_identical_and_sends_nothing(client, db, smtp_on):
    signup(client)
    client.cookies.clear()
    known = ask(client, "a@example.com")
    smtp_on.clear()
    unknown = ask(client, "nobody@example.com")
    assert unknown.status_code == known.status_code == 200
    strip = lambda t: re.sub(r"a@example\.com|nobody@example\.com", "X", t)
    assert strip(unknown.text) == strip(known.text)
    assert smtp_on == [] and db.scalars(select(PasswordReset)).all()[0].user_id


def test_the_code_is_stored_only_as_a_hash(client, db, smtp_on):
    signup(client)
    ask(client)
    code = code_from(smtp_on)
    row = db.scalars(select(PasswordReset)).one()
    assert code not in str(vars(row))


def test_correct_code_sets_the_new_password_and_signs_everyone_out(client, db, smtp_on):
    signup(client)
    assert db.scalars(select(UserSession)).all()
    client.cookies.clear()
    ask(client)
    r = confirm(client, code_from(smtp_on))
    assert r.status_code == 303 and r.headers["location"].startswith("/login")
    assert db.scalars(select(UserSession)).all() == []
    assert login(client, password=PW).status_code == 401
    assert login(client, password=NEW).status_code == 303


def test_a_code_works_once_only(client, db, smtp_on):
    signup(client)
    client.cookies.clear()
    ask(client)
    code = code_from(smtp_on)
    assert confirm(client, code).status_code == 303
    assert confirm(client, code, new="another-pass-12").status_code == 400


def test_wrong_code_is_refused_and_five_misses_burn_the_real_one(client, db, smtp_on):
    signup(client)
    client.cookies.clear()
    ask(client)
    real = code_from(smtp_on)
    wrong = "000000" if real != "000000" else "111111"
    for _ in range(pwreset.MAX_ATTEMPTS):
        assert confirm(client, wrong).status_code == 400
    assert confirm(client, real).status_code in (400, 429)        # locked out, and the real code is burnt
    assert login(client, password=PW).status_code == 303          # and the password never changed


def test_expired_code_is_refused(client, db, smtp_on):
    signup(client)
    client.cookies.clear()
    ask(client)
    row = db.scalars(select(PasswordReset)).one()
    row.expires_at = row.expires_at - timedelta(hours=1)
    db.commit()
    assert confirm(client, code_from(smtp_on)).status_code == 400


def test_a_code_for_one_account_never_resets_another(client, db, smtp_on):
    signup(client, "a@example.com")
    client.cookies.clear()
    signup(client, "b@example.com")
    client.cookies.clear()
    ask(client, "a@example.com")
    code_a = code_from(smtp_on)
    assert confirm(client, code_a, email="b@example.com").status_code == 400
    assert login(client, "b@example.com", PW).status_code == 303


def test_asking_again_quickly_does_not_send_another_email(client, db, smtp_on):
    signup(client)
    client.cookies.clear()
    ask(client)
    r = ask(client)
    assert r.status_code == 200 and len(smtp_on) == 1


def test_hourly_cap_on_codes_per_address(client, db, smtp_on):
    signup(client)
    client.cookies.clear()
    for _ in range(pwreset.MAX_PER_HOUR + 3):
        ask(client)
        for row in db.scalars(select(PasswordReset)).all():       # skip the one-minute gap
            row.created_at = row.created_at - timedelta(minutes=2)
        db.commit()
    assert len(smtp_on) == pwreset.MAX_PER_HOUR


def test_weak_or_mismatched_new_password_is_refused_and_keeps_the_code(client, db, smtp_on):
    signup(client)
    client.cookies.clear()
    ask(client)
    code = code_from(smtp_on)
    assert confirm(client, code, new="short").status_code == 400
    assert confirm(client, code, new=NEW, again="different-pass-1").status_code == 400
    assert confirm(client, code, new="x" * 300).status_code == 400
    assert confirm(client, code).status_code == 303


def test_without_email_set_up_nothing_is_sent_and_the_page_says_so(client, db, monkeypatch, smtp_on):
    monkeypatch.setattr(mailer, "get_settings", lambda: dataclasses.replace(get_settings()))
    signup(client)
    client.cookies.clear()
    r = ask(client)
    assert r.status_code == 200 and smtp_on == []
    assert "isn't set up" in client.get("/forgot").text


def test_malformed_input_never_500s(client, db, smtp_on):
    for email in ("", "no-at-sign", "x" * 400 + "@e.com", "a@b.com\nBcc: evil@x.com"):
        assert ask(client, email).status_code in (200, 400, 422)
    assert smtp_on == []
    assert client.post("/forgot/verify", data={"email": "a@example.com", "code": "abc", "new": NEW,
                                               "confirm": NEW}).status_code == 400
