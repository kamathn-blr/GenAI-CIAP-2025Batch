"""Read-only REST API, authenticated with an API key (never a login cookie)."""
from __future__ import annotations

import re
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.services import account, apikeys, expenses
from app.services.profile import current_month, get_profile
from app.services.summary import month_summary

router = APIRouter(prefix="/api/v1", tags=["api"])
MONTH = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def api_user(authorization: str | None = Header(None), x_api_key: str | None = Header(None),
             db: Session = Depends(get_db)) -> User:
    raw = x_api_key
    if raw is None and authorization and authorization.lower().startswith("bearer "):
        raw = authorization[7:].strip()
    try:
        user = apikeys.authenticate(db, raw)
    except apikeys.RateLimited as e:
        raise HTTPException(429, "Too many requests. Slow down.", headers={"Retry-After": str(e.retry_after)})
    if user is None:
        raise HTTPException(401, "Missing or invalid API key. Send it as 'Authorization: Bearer <key>'.",
                            headers={"WWW-Authenticate": "Bearer"})
    return user


@router.api_route("/export", methods=["GET", "POST"])
def export(user: User = Depends(api_user), db: Session = Depends(get_db)):
    """Everything stored for the key's owner: profile, budgets, expenses, audit trail, chat, plans."""
    return account.export_user_data(db, user.id)


@router.get("/me")
def me(user: User = Depends(api_user), db: Session = Depends(get_db)):
    profile = get_profile(db, user.id)
    return {"email": user.email, "display_name": profile.display_name if profile else None,
            "timezone": profile.timezone if profile else "Asia/Kolkata",
            "current_month": current_month(db, user.id)}


@router.get("/expenses")
def list_expenses(user: User = Depends(api_user), db: Session = Depends(get_db),
                  month: str | None = Query(None, pattern=MONTH.pattern), category: str | None = None,
                  kind: str | None = None, search: str | None = Query(None, max_length=100),
                  limit: int = Query(100, ge=1, le=1000)):
    rows = expenses.list_expenses(db, user.id, month=month, category=category, kind=kind,
                                  search=search, limit=limit)
    out = [{"id": e.id, "amount_paise": e.amount_paise, "category": e.category, "kind": e.kind,
            "merchant": e.merchant, "note": e.note, "spent_on": e.spent_on.isoformat(), "source": e.source}
           for e in rows]
    return {"count": len(out), "expenses": out}


@router.get("/summary")
def summary(user: User = Depends(api_user), db: Session = Depends(get_db),
            month: str | None = Query(None, pattern=MONTH.pattern)):
    profile = get_profile(db, user.id)
    today = datetime.now(ZoneInfo(profile.timezone if profile else "Asia/Kolkata")).date()
    return month_summary(db, user.id, month or current_month(db, user.id, today), today).as_dict()
