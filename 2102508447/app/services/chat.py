"""One coach exchange: hourly limit, the agent turn, and saving both messages. Shared by the web chat and WhatsApp."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.coach.agent import TurnResult, run_turn
from app.models import Message, User

MAX_TEXT = 2000
MAX_MESSAGES_PER_HOUR = 30
MUTATING = {"log_expenses", "update_expense", "delete_expense", "flag_regret", "set_budget"}


class ChatLimitReached(Exception):
    pass


def exchange(db: Session, user: User, text: str, llm, today) -> TurnResult:
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=1)
    recent = db.scalar(select(func.count()).select_from(Message).where(
        Message.user_id == user.id, Message.role == "user", Message.created_at >= cutoff))
    if recent >= MAX_MESSAGES_PER_HOUR:   # protects the shared free model quota from one account
        raise ChatLimitReached()
    result = run_turn(db, user, text, llm, today)
    db.add(Message(user_id=user.id, role="user", content=text))
    db.add(Message(user_id=user.id, role="assistant", content=result.reply, prompt_version=result.prompt_version))
    db.commit()
    return result


def changed_expenses(result: TurnResult) -> bool:
    return any(tr["name"] in MUTATING and "error" not in tr["result"] for tr in result.tool_results)
