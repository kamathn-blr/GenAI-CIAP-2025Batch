from __future__ import annotations

from fastapi import APIRouter, Depends, Form, HTTPException
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.money import to_paise
from app.periods import today_for
from app.security import current_user
from app.services import recovery
from app.services.profile import get_profile

router = APIRouter()


def banner_for(db: Session, user: User):
    """Offer a plan if there is a slip, then return the current check-in (or None)."""
    profile = get_profile(db, user.id)
    today = today_for(profile.timezone if profile else "Asia/Kolkata")
    recovery.propose_plan(db, user.id, today)
    return recovery.plan_checkin(db, user.id, today)


@router.post("/plans/{plan_id}/respond")
def respond(plan_id: int, status: str = Form(...), daily_cap: str = Form(""),
            next: str = Form("/dashboard"), user: User = Depends(current_user),
            db: Session = Depends(get_db)):
    try:
        cap = to_paise(daily_cap) if daily_cap.strip() else None
        recovery.set_plan_status(db, user.id, plan_id, status, cap)
    except LookupError:
        raise HTTPException(404, "Plan not found")
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    target = next if next in {"/dashboard", "/chat"} else "/dashboard"
    return RedirectResponse(target, status_code=303)
