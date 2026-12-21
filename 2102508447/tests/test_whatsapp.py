"""WhatsApp bot (Meta Cloud API): signed webhook in, one reply out, accounts linked by a one-time code."""
import dataclasses
import hashlib
import hmac
import json
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.config import get_settings
from app.deps import get_llm
from app.main import app
from app.models import (Expense, Message, User, WhatsappCode, WhatsappLink, WhatsappMessage)
from app.services import chat as chat_svc
from app.services import whatsapp
from tests.fakes import FakeLLM
from tests.helpers import sign_up

APP_SECRET = "test-app-secret"
VERIFY = "test-verify-token"
PHONE_A, PHONE_B = "919876543210", "919123456789"


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    real = get_settings()
    cfg = dataclasses.replace(real, whatsapp_app_secret=APP_SECRET, whatsapp_verify_token=VERIFY,
                              whatsapp_access_token="tok", whatsapp_phone_number_id="123",
                              whatsapp_number="911234567890")
    monkeypatch.setattr(whatsapp, "get_settings", lambda: cfg)
    sent = []
    monkeypatch.setattr(whatsapp, "_post_message", lambda to, body: sent.append((to, body)))
    return sent


def use_llm(*replies):
    llm = FakeLLM(*replies)
    app.dependency_overrides[get_llm] = lambda: llm
    return llm


def payload(phone, text="hi", mid="wamid.1", mtype="text"):
    msg = {"from": phone, "id": mid, "timestamp": "1", "type": mtype}
    if mtype == "text":
        msg["text"] = {"body": text}
    return {"object": "whatsapp_business_account", "entry": [{"id": "1", "changes": [{"field": "messages", "value": {
        "messaging_product": "whatsapp", "metadata": {"phone_number_id": "123"},
        "contacts": [{"wa_id": phone, "profile": {"name": "Someone"}}], "messages": [msg]}}]}]}


def post(client, body, secret=APP_SECRET, signed=True):
    raw = json.dumps(body).encode()
    headers = {"Content-Type": "application/json"}
    if signed:
        headers["X-Hub-Signature-256"] = "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return client.post("/whatsapp/webhook", content=raw, headers=headers)


def user_with_code(client, db, email="a@example.com"):
    sign_up(client, email)
    user = db.scalars(select(User).where(User.email == email)).one()
    return user, whatsapp.create_link_code(db, user.id)


def link(client, db, phone=PHONE_A, email="a@example.com", mid="wamid.link"):
    user, code = user_with_code(client, db, email)
    post(client, payload(phone, f"link {code}", mid=mid))
    return user


# ---- handshake & signature -------------------------------------------------------------------
def test_handshake_echoes_the_challenge_for_the_right_token(client):
    r = client.get("/whatsapp/webhook", params={"hub.mode": "subscribe", "hub.verify_token": VERIFY,
                                                 "hub.challenge": "12345"})
    assert r.status_code == 200 and r.text == "12345"


def test_handshake_refuses_a_wrong_token(client):
    r = client.get("/whatsapp/webhook", params={"hub.mode": "subscribe", "hub.verify_token": "nope",
                                                 "hub.challenge": "12345"})
    assert r.status_code == 403


def test_unsigned_or_wrongly_signed_posts_are_refused_and_ignored(client, db, configured):
    use_llm("never used")
    assert post(client, payload(PHONE_A), signed=False).status_code == 403
    assert post(client, payload(PHONE_A), secret="wrong").status_code == 403
    assert configured == [] and db.scalars(select(WhatsappMessage)).all() == []


def test_signature_must_match_the_exact_body(client, configured):
    raw = json.dumps(payload(PHONE_A)).encode()
    sig = "sha256=" + hmac.new(APP_SECRET.encode(), raw, hashlib.sha256).hexdigest()
    r = client.post("/whatsapp/webhook", content=raw + b" ", headers={"X-Hub-Signature-256": sig})
    assert r.status_code == 403


def test_everything_is_off_until_configured(client, monkeypatch):
    off = dataclasses.replace(get_settings())
    monkeypatch.setattr(whatsapp, "get_settings", lambda: off)
    assert client.get("/whatsapp/webhook", params={"hub.mode": "subscribe", "hub.verify_token": "",
                                                   "hub.challenge": "1"}).status_code == 404
    assert client.post("/whatsapp/webhook", content=b"{}").status_code == 404


# ---- linking ---------------------------------------------------------------------------------
def test_unknown_number_gets_instructions_once_an_hour(client, db, configured):
    use_llm("never used")
    post(client, payload(PHONE_A, "hello", mid="m1"))
    post(client, payload(PHONE_A, "hello again", mid="m2"))
    assert len(configured) == 1 and configured[0][0] == PHONE_A
    assert "Settings" in configured[0][1] and "link" in configured[0][1].lower()


def test_a_code_links_the_number_to_the_account(client, db, configured):
    user, code = user_with_code(client, db)
    post(client, payload(PHONE_A, f"link {code}"))
    assert db.scalars(select(WhatsappLink)).one().user_id == user.id
    assert "connected" in configured[-1][1].lower()
    assert db.scalars(select(WhatsappCode)).all() == []            # single use


def test_code_works_with_any_case_and_spacing(client, db, configured):
    user, code = user_with_code(client, db)
    post(client, payload(PHONE_A, f"  LINK   {code.lower()} "))
    assert db.scalars(select(WhatsappLink)).one().user_id == user.id


def test_wrong_and_expired_codes_do_not_link(client, db, configured):
    user, code = user_with_code(client, db)
    post(client, payload(PHONE_A, "link WRONG123", mid="m1"))
    row = db.scalars(select(WhatsappCode)).one()
    row.expires_at = row.expires_at - timedelta(hours=1)
    db.commit()
    post(client, payload(PHONE_A, f"link {code}", mid="m2"))
    assert db.scalars(select(WhatsappLink)).all() == []
    assert any("didn" in b.lower() or "expired" in b.lower() for _, b in configured)


def test_phone_number_is_stored_only_as_a_hash(client, db):
    link(client, db)
    dump = " ".join(str(vars(r)) for model in (WhatsappLink, WhatsappCode, WhatsappMessage)
                    for r in db.scalars(select(model)))
    assert PHONE_A not in dump and PHONE_A[-6:] not in dump
    assert db.scalars(select(WhatsappLink)).one().phone_hash


def test_one_number_cannot_serve_two_accounts(client, db, configured):
    a = link(client, db, PHONE_A, "a@example.com", "m1")
    client.cookies.clear()
    b, code_b = user_with_code(client, db, "b@example.com")
    post(client, payload(PHONE_A, f"link {code_b}", mid="m2"))
    links = db.scalars(select(WhatsappLink)).all()
    assert [l.user_id for l in links] == [a.id]                    # still only A


def test_unlink_by_message_and_from_settings(client, db, configured):
    use_llm("never used")
    link(client, db)
    post(client, payload(PHONE_A, "unlink", mid="m9"))
    assert db.scalars(select(WhatsappLink)).all() == []
    assert "disconnected" in configured[-1][1].lower()
    # reconnect then unlink from the settings page
    client.cookies.clear()
    link(client, db, PHONE_A, "c@example.com", "m10")
    assert client.post("/settings/whatsapp/unlink", follow_redirects=False).status_code == 303
    assert db.scalars(select(WhatsappLink)).all() == []


# ---- chatting --------------------------------------------------------------------------------
def test_linked_number_chats_with_the_coach_and_gets_exactly_one_reply(client, db, configured):
    user = link(client, db)
    configured.clear()
    use_llm("You've spent a little this week.")
    r = post(client, payload(PHONE_A, "how am I doing?", mid="m2"))
    assert r.status_code == 200
    assert configured == [(PHONE_A, "You've spent a little this week.")]
    rows = db.scalars(select(Message).order_by(Message.id)).all()
    assert [(m.user_id, m.role) for m in rows] == [(user.id, "user"), (user.id, "assistant")]


def test_two_numbers_never_see_each_others_data(client, db, configured):
    a = link(client, db, PHONE_A, "a@example.com", "m1")
    client.cookies.clear()
    b = link(client, db, PHONE_B, "b@example.com", "m2")
    from app.services import expenses
    from datetime import date
    expenses.add_expense(db, a.id, amount_paise=77_700, category="Dining", kind="want",
                         spent_on=date(2026, 11, 1), merchant="only-a")
    llm = use_llm("ok")
    post(client, payload(PHONE_B, "hi", mid="m3"))
    msgs = db.scalars(select(Message)).all()
    assert msgs and all(m.user_id == b.id for m in msgs)
    assert "only-a" not in " ".join(str(c) for c in llm.calls)


def test_logging_an_expense_by_whatsapp_lands_in_the_right_account(client, db, configured):
    from app.llm.base import LLMReply, ToolCall
    user = link(client, db)
    verdict = json.dumps({"category": "Dining", "kind": "want", "confidence": 0.9, "reason": "x"})
    use_llm(LLMReply(None, [ToolCall("c1", "log_expenses", {"items": [
        {"description": "lunch", "amount_text": "450"}]})], "fake"), verdict, "Logged it.")
    post(client, payload(PHONE_A, "450 on lunch", mid="m2"))
    e = db.scalars(select(Expense)).one()
    assert e.user_id == user.id and e.amount_paise == 45_000


def test_meta_retries_are_processed_once(client, db, configured):
    link(client, db)
    configured.clear()
    llm = use_llm("first", "second")
    post(client, payload(PHONE_A, "hi", mid="same"))
    post(client, payload(PHONE_A, "hi", mid="same"))
    assert len(configured) == 1 and len(llm.calls) == 1


def test_non_text_messages_get_a_polite_answer(client, db, configured):
    link(client, db)
    configured.clear()
    post(client, payload(PHONE_A, mtype="image", mid="m2"))
    assert len(configured) == 1 and "text" in configured[0][1].lower()


def test_status_updates_are_ignored(client, db, configured):
    body = {"object": "whatsapp_business_account", "entry": [{"changes": [{"field": "messages", "value": {
        "statuses": [{"id": "x", "status": "delivered", "recipient_id": PHONE_A}]}}]}]}
    assert post(client, body).status_code == 200 and configured == []


def test_hourly_limit_is_shared_and_costs_no_model_call(client, db, configured, monkeypatch):
    link(client, db)
    configured.clear()
    monkeypatch.setattr(chat_svc, "MAX_MESSAGES_PER_HOUR", 1)
    llm = use_llm("one", "two")
    post(client, payload(PHONE_A, "a", mid="m2"))
    post(client, payload(PHONE_A, "b", mid="m3"))
    assert len(llm.calls) == 1 and "limit" in configured[-1][1].lower()


def test_a_sender_failure_does_not_break_the_webhook(client, db, monkeypatch):
    link(client, db)
    use_llm("hi")
    def boom(to, body):
        raise RuntimeError("meta is down")
    monkeypatch.setattr(whatsapp, "_post_message", boom)
    assert post(client, payload(PHONE_A, "x", mid="m2")).status_code == 200


def test_a_model_outage_still_answers_politely(client, db, configured):
    from app.llm.base import LLMError
    link(client, db)
    configured.clear()
    use_llm(*[LLMError("down")] * 6)
    post(client, payload(PHONE_A, "hello", mid="m2"))
    assert len(configured) == 1 and configured[0][1]


# ---- formatting ------------------------------------------------------------------------------
def test_markdown_becomes_whatsapp_formatting():
    out = whatsapp.to_whatsapp("## Summary\n**Dining** is up.\n- one\n- two\n\n| Cat | Amt |\n|---|---|\n| Dining | ₹500 |")
    assert "**" not in out and "*Dining*" in out and "*Summary*" in out and "• one" in out
    assert "|---" not in out and "Dining" in out and "₹500" in out


def test_long_replies_are_cut_to_the_whatsapp_limit():
    assert len(whatsapp.to_whatsapp("x" * 9000)) <= 4000


# ---- settings page ---------------------------------------------------------------------------
def test_settings_shows_a_code_and_connection_state(client, db):
    sign_up(client)
    r = client.post("/settings/whatsapp/code")
    assert r.status_code == 200 and "link " in r.text and "wa.me/911234567890" in r.text
    code = db.scalars(select(WhatsappCode)).one().code
    assert code in r.text
    again = client.post("/settings/whatsapp/code")                    # a new code replaces the old one
    assert len(db.scalars(select(WhatsappCode)).all()) == 1 and again.status_code == 200
