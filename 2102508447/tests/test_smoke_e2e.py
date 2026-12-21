"""End-to-end happy path through the real HTTP app with a scripted LLM."""
import json

from sqlalchemy import select

from app.deps import get_llm
from app.llm.base import LLMReply, ToolCall
from app.main import app
from app.models import Expense
from tests.fakes import FakeLLM
from tests.helpers import sign_up


def test_sign_up_budget_chat_dashboard_and_isolation(client, db):
    sign_up(client, "asha@example.com")
    client.post("/budget", data={"monthly_income": "50000", "fixed_costs": "15000",
                                 "savings_goal": "5000", "month_start_day": "1",
                                 "total_limit": "30000", "limit_Dining": "5000"})
    verdict = json.dumps({"category": "Dining", "kind": "want", "confidence": 0.9,
                          "reason": "Eating out is a comfort"})
    llm = FakeLLM(
        LLMReply(None, [ToolCall("c1", "log_expenses", {"items": [
            {"description": "paratha at Sardar dhaba", "amount_text": "450"}]})], "fake"),
        verdict,
        "Logged ₹450 under Dining as a want.")
    app.dependency_overrides[get_llm] = lambda: llm
    reply = client.post("/chat/send", json={"text": "450 on paratha at Sardar dhaba"}).json()
    assert reply["expenses_changed"] is True and "₹450" in reply["reply"]

    dash = client.get("/dashboard").text
    assert "₹450" in dash and "₹29,550" in dash
    assert "paratha at Sardar dhaba" in client.get("/history?month=all").text

    client.post("/logout")
    sign_up(client, "friend@example.com")
    assert "₹450" not in client.get("/dashboard").text
    assert "paratha at Sardar dhaba" not in client.get("/history?month=all").text
    assert "paratha at Sardar dhaba" not in client.get("/chat").text
    assert len(db.scalars(select(Expense)).all()) == 1
