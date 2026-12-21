"""Webhooks: signed JSON events pushed to a URL the user owns."""
import hashlib
import hmac
import json
from datetime import date

import pytest
from sqlalchemy import select

from app.models import Webhook, WebhookDelivery
from app.services import expenses, profile, webhooks
from tests.helpers import sign_up

TODAY = date(2026, 11, 7)
PUBLIC_IP = "93.184.216.34"


@pytest.fixture(autouse=True)
def fake_network(monkeypatch):
    sent = []
    monkeypatch.setattr(webhooks, "_resolve", lambda host: [PUBLIC_IP])

    def fake_send(url, body, headers):
        sent.append({"url": url, "body": body, "headers": headers})
        return 200
    monkeypatch.setattr(webhooks, "_send", fake_send)
    return sent


def _hook(db, user, url="https://example.org/hook", events="*"):
    return webhooks.create_webhook(db, user.id, url, events)


@pytest.mark.parametrize("url", [
    "http://example.org/hook", "ftp://example.org/x", "https://localhost/x", "https://127.0.0.1/x",
    "https://10.0.0.5/x", "https://192.168.1.1/x", "https://169.254.169.254/latest/meta-data",
    "https://[::1]/x", "https://user:pw@example.org/x", "https:///nohost", "not a url", "",
    "https://example.org/" + "a" * 600,
])
def test_unsafe_or_malformed_urls_are_refused(db, make_user, url):
    with pytest.raises(ValueError):
        _hook(db, make_user(), url)


def test_hostname_that_resolves_to_a_private_address_is_refused(db, make_user, monkeypatch):
    monkeypatch.setattr(webhooks, "_resolve", lambda host: ["10.1.2.3"])
    with pytest.raises(ValueError):
        _hook(db, make_user(), "https://innocent.example.org/x")


def test_unresolvable_hostname_is_refused(db, make_user, monkeypatch):
    monkeypatch.setattr(webhooks, "_resolve", lambda host: [])
    with pytest.raises(ValueError):
        _hook(db, make_user(), "https://nope.example.org/x")


def test_at_most_five_webhooks_and_known_events_only(db, make_user):
    u = make_user()
    for i in range(5):
        _hook(db, u, f"https://example.org/{i}")
    with pytest.raises(ValueError):
        _hook(db, u, "https://example.org/6")
    with pytest.raises(ValueError):
        webhooks.create_webhook(db, make_user("b@example.com").id, "https://example.org/x", "expense.exploded")


def test_signature_roundtrip_and_tamper_detection(db, make_user):
    u = make_user()
    hook = _hook(db, u)
    secret = webhooks.secret_for(hook)
    body = b'{"hello":"world"}'
    header = webhooks.sign(secret, body, timestamp=1_700_000_000)
    assert header.startswith("t=1700000000,v1=")
    assert webhooks.verify(secret, body, header, now=1_700_000_100)
    assert not webhooks.verify(secret, body + b" ", header, now=1_700_000_100)
    assert not webhooks.verify("whsec_wrong", body, header, now=1_700_000_100)
    assert not webhooks.verify(secret, body, header, now=1_700_009_999)      # too old: replay


def test_each_webhook_has_its_own_secret(db, make_user):
    u = make_user()
    a, b = _hook(db, u, "https://example.org/a"), _hook(db, u, "https://example.org/b")
    assert webhooks.secret_for(a) != webhooks.secret_for(b)
    assert webhooks.secret_for(a).startswith("whsec_")


def test_adding_an_expense_delivers_a_signed_event(db, make_user, fake_network):
    u = make_user()
    hook = _hook(db, u)
    e = expenses.add_expense(db, u.id, amount_paise=45_000, category="Dining", kind="want",
                             spent_on=TODAY, merchant="Blue Tokai")
    assert len(fake_network) == 1
    call = fake_network[0]
    payload = json.loads(call["body"])
    assert payload["type"] == "expense.created"
    assert payload["data"]["expense"]["id"] == e.id and payload["data"]["expense"]["amount_paise"] == 45_000
    assert call["headers"]["X-ExpenseCoach-Event"] == "expense.created"
    assert webhooks.verify(webhooks.secret_for(hook), call["body"], call["headers"]["X-ExpenseCoach-Signature"])
    assert "email" not in call["body"].decode() and "password" not in call["body"].decode()
    d = db.scalars(select(WebhookDelivery)).one()
    assert d.status == "delivered" and d.response_code == 200


def test_update_and_delete_events(db, make_user, fake_network):
    u = make_user()
    _hook(db, u)
    e = expenses.add_expense(db, u.id, amount_paise=100, category="Dining", kind="want", spent_on=TODAY)
    expenses.update_expense(db, u.id, e.id, amount_paise=200)
    expenses.delete_expense(db, u.id, e.id)
    assert [json.loads(c["body"])["type"] for c in fake_network] == [
        "expense.created", "expense.updated", "expense.deleted"]


def test_budget_and_import_events(db, make_user, fake_network):
    u = make_user()
    _hook(db, u)
    profile.save_profile(db, u.id, display_name="A", monthly_income_paise=100)
    profile.set_budget(db, u.id, "2026-11", 1000, {"Dining": 100}, today=TODAY)
    kinds = [json.loads(c["body"])["type"] for c in fake_network]
    assert kinds == ["budget.updated"]
    assert json.loads(fake_network[0]["body"])["data"]["budget"]["total_limit_paise"] == 1000


def test_event_filter_only_sends_subscribed_events(db, make_user, fake_network):
    u = make_user()
    _hook(db, u, events="expense.deleted")
    e = expenses.add_expense(db, u.id, amount_paise=100, category="Dining", kind="want", spent_on=TODAY)
    assert fake_network == []
    expenses.delete_expense(db, u.id, e.id)
    assert len(fake_network) == 1


def test_sample_data_never_triggers_events(db, make_user, fake_network):
    u = make_user()
    _hook(db, u)
    expenses.add_expense(db, u.id, amount_paise=100, category="Dining", kind="want", spent_on=TODAY,
                         source="sample")
    assert fake_network == []


def test_events_only_reach_the_owners_webhooks(db, make_user, fake_network):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    _hook(db, b, "https://b.example.org/hook")
    expenses.add_expense(db, a.id, amount_paise=100, category="Dining", kind="want", spent_on=TODAY)
    assert fake_network == []


def test_a_failing_receiver_never_breaks_the_main_action(db, make_user, monkeypatch):
    def boom(url, body, headers):
        raise RuntimeError("receiver exploded")
    monkeypatch.setattr(webhooks, "_send", boom)
    u = make_user()
    _hook(db, u)
    e = expenses.add_expense(db, u.id, amount_paise=100, category="Dining", kind="want", spent_on=TODAY)
    assert e.id is not None
    d = db.scalars(select(WebhookDelivery)).one()
    assert d.status == "failed" and d.attempts == 1 and d.error


def test_non_2xx_counts_as_failure(db, make_user, monkeypatch):
    monkeypatch.setattr(webhooks, "_send", lambda url, body, headers: 500)
    u = make_user()
    _hook(db, u)
    expenses.add_expense(db, u.id, amount_paise=100, category="Dining", kind="want", spent_on=TODAY)
    d = db.scalars(select(WebhookDelivery)).one()
    assert d.status == "failed" and d.response_code == 500


def test_webhook_is_switched_off_after_repeated_failures(db, make_user, monkeypatch):
    monkeypatch.setattr(webhooks, "_send", lambda url, body, headers: 503)
    u = make_user()
    hook = _hook(db, u)
    for _ in range(webhooks.MAX_CONSECUTIVE_FAILURES):
        expenses.add_expense(db, u.id, amount_paise=100, category="Dining", kind="want", spent_on=TODAY)
    db.refresh(hook)
    assert hook.active is False and hook.disabled_reason


def test_dns_rebinding_is_caught_at_delivery_time(db, make_user, monkeypatch, fake_network):
    u = make_user()
    _hook(db, u)
    monkeypatch.setattr(webhooks, "_resolve", lambda host: ["127.0.0.1"])     # changed after creation
    expenses.add_expense(db, u.id, amount_paise=100, category="Dining", kind="want", spent_on=TODAY)
    assert fake_network == []
    d = db.scalars(select(WebhookDelivery)).one()
    assert d.status == "failed" and "blocked" in d.error


def test_resend_and_test_event_and_rotate(db, make_user, fake_network, monkeypatch):
    u = make_user()
    hook = _hook(db, u)
    old_secret = webhooks.secret_for(hook)
    assert webhooks.send_test(db, u.id, hook.id) is True
    assert json.loads(fake_network[-1]["body"])["type"] == "webhook.test"
    monkeypatch.setattr(webhooks, "_send", lambda url, body, headers: 500)
    expenses.add_expense(db, u.id, amount_paise=100, category="Dining", kind="want", spent_on=TODAY)
    failed = db.scalars(select(WebhookDelivery).where(WebhookDelivery.status == "failed")).one()
    monkeypatch.setattr(webhooks, "_send", lambda url, body, headers: 200)
    assert webhooks.resend(db, u.id, failed.id) is True
    db.refresh(failed)
    assert failed.status == "delivered" and failed.attempts == 2
    assert webhooks.rotate_secret(db, u.id, hook.id) is True
    assert webhooks.secret_for(hook) != old_secret


def test_other_users_cannot_touch_my_webhook(db, make_user):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    hook = _hook(db, a)
    assert webhooks.send_test(db, b.id, hook.id) is False
    assert webhooks.rotate_secret(db, b.id, hook.id) is False
    assert webhooks.delete_webhook(db, b.id, hook.id) is False
    assert db.get(Webhook, hook.id) is not None


def test_old_delivery_log_is_trimmed(db, make_user):
    u = make_user()
    hook = _hook(db, u)
    for _ in range(webhooks.KEEP_DELIVERIES + 20):
        webhooks.emit(db, u.id, "webhook.test", {"hello": "x"})
    n = len(db.scalars(select(WebhookDelivery).where(WebhookDelivery.webhook_id == hook.id)).all())
    assert n <= webhooks.KEEP_DELIVERIES


def test_settings_page_manages_webhooks(client, db):
    sign_up(client)
    r = client.post("/settings/webhooks", data={"url": "https://example.org/hook", "events": "*"},
                    follow_redirects=False)
    assert r.status_code == 303
    page = client.get("/settings").text
    assert "https://example.org/hook" in page and "whsec_" in page
    hook = db.scalars(select(Webhook)).one()
    assert client.post(f"/settings/webhooks/{hook.id}/test", follow_redirects=False).status_code == 303
    assert client.post("/settings/webhooks", data={"url": "https://127.0.0.1/x"}).status_code == 400
    assert client.post(f"/settings/webhooks/{hook.id}/delete", follow_redirects=False).status_code == 303
    assert db.scalars(select(Webhook)).first() is None
