import json

from sqlalchemy import select

from app.deps import get_llm
from app.llm.base import LLMError, LLMReply, ToolCall
from app.main import app
from app.models import Expense, Message, User
from tests.fakes import FakeLLM
from tests.helpers import sign_up


def use_llm(*replies):
    llm = FakeLLM(*replies)
    app.dependency_overrides[get_llm] = lambda: llm
    return llm


def send(client, text):
    return client.post("/chat/send", json={"text": text})


def test_chat_page_requires_login(client):
    assert client.get("/chat", follow_redirects=False).status_code == 303


def test_anonymous_send_is_401(client):
    assert send(client, "hi").status_code == 401


def test_send_stores_both_messages_for_this_user(client, db):
    sign_up(client)
    use_llm("Hello! Tell me what you spent.")
    r = send(client, "hi")
    assert r.status_code == 200
    assert r.json() == {"reply": "Hello! Tell me what you spent.", "html": "<p>Hello! Tell me what you spent.</p>", "degraded": False,
                        "expenses_changed": False, "model": "fake"}
    rows = db.scalars(select(Message).order_by(Message.id)).all()
    assert [(m.role, m.content) for m in rows] == [("user", "hi"),
                                                   ("assistant", "Hello! Tell me what you spent.")]
    uid = db.scalars(select(User)).one().id
    assert all(m.user_id == uid for m in rows) and rows[1].prompt_version


def test_logging_through_chat_reports_expenses_changed(client, db):
    sign_up(client)
    verdict = json.dumps({"category": "Dining", "kind": "want", "confidence": 0.9, "reason": "x"})
    use_llm(LLMReply(None, [ToolCall("c1", "log_expenses", {"items": [
        {"description": "lunch", "amount_text": "450"}]})], "fake"), verdict, "Logged it.")
    r = send(client, "450 on lunch")
    assert r.json()["expenses_changed"] is True
    assert db.scalars(select(Expense)).one().amount_paise == 45000


def test_provider_failure_is_reported_as_degraded(client):
    sign_up(client)
    use_llm(LLMError("down"))
    j = send(client, "hi").json()
    assert j["degraded"] is True and "unavailable" in j["reply"]


def test_empty_and_overlong_text_rejected(client):
    sign_up(client)
    use_llm("never called")
    assert send(client, "   ").status_code == 400
    assert send(client, "x" * 2001).status_code == 400


def test_chat_page_never_shows_another_users_messages(client, db, make_user):
    sign_up(client)
    other = make_user("b@example.com")
    db.add(Message(user_id=other.id, role="user", content="SECRET-OF-B"))
    db.commit()
    use_llm("ok")
    send(client, "mine")
    page = client.get("/chat").text
    assert "mine" in page and "SECRET-OF-B" not in page


def test_message_html_is_escaped(client, db):
    sign_up(client)
    uid = db.scalars(select(User)).one().id
    db.add(Message(user_id=uid, role="assistant", content="<script>alert(1)</script>"))
    db.commit()
    page = client.get("/chat").text
    assert "<script>alert(1)</script>" not in page and "&lt;script&gt;" in page


def test_clear_removes_only_own_messages(client, db, make_user):
    sign_up(client)
    other = make_user("b@example.com")
    uid = db.scalars(select(User).where(User.email == "a@example.com")).one().id
    db.add_all([Message(user_id=uid, role="user", content="mine"),
                Message(user_id=other.id, role="user", content="theirs")])
    db.commit()
    assert client.post("/chat/clear", follow_redirects=False).status_code == 303
    left = db.scalars(select(Message)).all()
    assert [m.content for m in left] == ["theirs"]


def test_new_user_sees_budget_setup_prompt(client):
    sign_up(client)
    assert "Finish your setup" in client.get("/chat").text


def test_reply_comes_back_as_safe_html_too(client):
    sign_up(client)
    use_llm("Logged **Dining** for you <script>x</script>")
    j = send(client, "hi").json()
    assert "<strong>Dining</strong>" in j["html"] and "<script>" not in j["html"]
    assert j["reply"].startswith("Logged **Dining**")        # plain text is still returned


def test_chat_page_renders_stored_assistant_messages_as_html_but_user_messages_as_text(client, db):
    sign_up(client)
    uid = db.scalars(select(User)).one().id
    db.add(Message(user_id=uid, role="assistant", content="Hello **bold** <b>x</b>"))
    db.add(Message(user_id=uid, role="user", content="I said **not bold** <i>y</i>"))
    db.commit()
    page = client.get("/chat").text
    assert "<strong>bold</strong>" in page and "&lt;b&gt;x&lt;/b&gt;" in page
    assert "**not bold**" in page and "<i>y</i>" not in page
