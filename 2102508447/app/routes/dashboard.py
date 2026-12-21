from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.periods import is_valid_month, today_for
from app.routes.plans import banner_for
from app.security import current_user
from app.services.profile import current_month, get_profile
from app.services.sample import sample_state
from app.services.summary import daily_spend, month_summary
from app.templating import templates

router = APIRouter()


@router.get("/dashboard")
def dashboard(request: Request, month: str = "", user: User = Depends(current_user),
              db: Session = Depends(get_db)):
    if month and not is_valid_month(month):
        raise HTTPException(400, "Period must look like 2026-11.")
    profile = get_profile(db, user.id)
    today = today_for(profile.timezone if profile else "Asia/Kolkata")
    period = month or current_month(db, user.id, today)
    summary = month_summary(db, user.id, period, today)
    days = daily_spend(db, user.id, period, today)
    allowance = summary.per_day_left_paise if summary.per_day_left_paise and summary.per_day_left_paise > 0 else None
    # Scale to typical days (3x the median) so one big fixed bill (rent) cannot flatten every other day;
    # that bill is drawn clipped, and its exact amount is in the tooltip.
    spent_days = sorted(d["paise"] for d in days if d["paise"])
    median = spent_days[len(spent_days) // 2] if spent_days else 0
    top = max(1, min(spent_days[-1], 3 * median)) if spent_days else 1
    for d in days:      # geometry only; every figure shown comes from the database
        d["height"] = min(100, round(d["paise"] / top * 100, 1)) if d["paise"] else 0
        d["clipped"] = d["paise"] > top
    line_pct = min(100.0, round(allowance / top * 100, 1)) if allowance else None
    over = summary.remaining_paise is not None and summary.remaining_paise < 0
    # the hero already says "you are over budget by ...", so do not repeat it in the warnings box
    warnings = [w for w in summary.warnings if not (over and w.startswith("You are over this period"))]
    return templates.TemplateResponse(request, "dashboard.html", {
        "user": user, "active": "dashboard", "s": summary, "data": summary.as_dict(),
        "days": days, "allowance": allowance, "line_pct": line_pct,
        "sample_state": sample_state(db, user.id), "warnings": warnings,
        "checkin": banner_for(db, user),
    })
