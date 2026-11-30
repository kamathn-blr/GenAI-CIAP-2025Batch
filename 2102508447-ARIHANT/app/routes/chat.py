from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.chatfmt import render_chat
from app.db import get_db
from app.deps import get_llm
from app.models import Message, User
from app.periods import today_for
from app.routes.plans import banner_for
from app.security import current_user
from app.services.chat import (MAX_MESSAGES_PER_HOUR, MAX_TEXT, MUTATING, ChatLimitReached,
                               changed_expenses, exchange)
from app.services.profile import current_month, get_profile
from app.services.summary import month_summary
from app.templating import templates

router = APIRouter()
SHOWN = 60


class SendBody(BaseModel):
    text: str


def _today(db: Session, user: User):
    p = get_profile(db, user.id)
    return today_for(p.timezone if p else "Asia/Kolkata")


@router.get("/chat")
def chat_page(request: Request, welcome: int = 0, user: User = Depends(current_user),
              db: Session = Depends(get_db)):
    rows = db.scalars(select(Message).where(Message.user_id == user.id)
                      .order_by(Message.id.desc()).limit(SHOWN)).all()
    today = _today(db, user)
    summary = month_summary(db, user.id, current_month(db, user.id, today), today)
    return templates.TemplateResponse(request, "chat.html", {
        "user": user, "active": "chat", "messages": list(reversed(rows)),
        "greeting": (get_profile(db, user.id).display_name if welcome and get_profile(db, user.id) else None),
        "missing": summary.missing, "checkin": banner_for(db, user)})


@router.post("/chat/send")
def send(body: SendBody, user: User = Depends(current_user), db: Session = Depends(get_db),
         llm=Depends(get_llm)):
    text = body.text.strip()
    if not text:
        raise HTTPException(400, "Type a message first.")
    if len(text) > MAX_TEXT:
        raise HTTPException(400, f"Messages are limited to {MAX_TEXT} characters.")
    try:
        result = exchange(db, user, text, llm, _today(db, user))
    except ChatLimitReached:
        raise HTTPException(429, f"You've reached the limit of {MAX_MESSAGES_PER_HOUR} messages per hour. "
                                 "Please try again a little later.")
    changed = changed_expenses(result)
    return {"reply": result.reply, "html": str(render_chat(result.reply)),
            "degraded": result.degraded, "expenses_changed": changed, "model": result.provider or None}


@router.post("/chat/clear")
def clear(user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(Message).where(Message.user_id == user.id))
    db.commit()
    return RedirectResponse("/chat", status_code=303)
