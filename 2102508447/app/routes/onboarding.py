from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.money import to_paise
from app.onboarding import GOALS, OCCUPATIONS, OCCUPATION_LABELS, clean_goals
from app.security import current_user
from app.services import profile as svc
from app.templating import templates

router = APIRouter()
MAX_NAME = 100
MAX_ABOUT = 1000


def _amount(form, key: str) -> int:
    raw = str(form.get(key, "")).strip()
    if not raw:
        return 0
    try:
        return to_paise(raw)
    except ValueError as exc:
        raise ValueError(f"'{raw[:30]}' is not a valid amount.") from exc


def parse_setup(form) -> dict:
    """Validate every answer before anything is written. Raises ValueError with a message for the person."""
    name = str(form.get("display_name", "")).strip()
    if not name:
        raise ValueError("Tell us what to call you.")
    if len(name) > MAX_NAME:
        raise ValueError("That name is too long.")
    occupation = str(form.get("occupation", "")).strip() or None
    if occupation is not None and occupation not in OCCUPATION_LABELS:
        raise ValueError("Pick what you do from the list.")
    goals = clean_goals(form.getlist("goals"))
    about = str(form.get("background", "")).strip()
    if len(about) > MAX_ABOUT:
        raise ValueError("The details are too long; please keep them under 1,000 characters.")
    try:
        start_day = int(str(form.get("month_start_day", "1")).strip() or 1)
    except ValueError as exc:
        raise ValueError("Month start day must be a number between 1 and 28.") from exc
    if not 1 <= start_day <= 28:
        raise ValueError("Month start day must be between 1 and 28.")
    income, fixed, savings, limit = (_amount(form, k) for k in
                                     ("monthly_income", "fixed_costs", "savings_goal", "total_limit"))
    if min(income, fixed, savings, limit) < 0:
        raise ValueError("Amounts cannot be negative.")
    return {"display_name": name, "occupation": occupation, "goals": goals, "background": about or None,
            "monthly_income_paise": income, "fixed_costs_paise": fixed, "savings_goal_paise": savings,
            "month_start_day": start_day, "_limit": limit}


def _page(request: Request, user: User, db: Session, *, error=None, form=None, goals_selected=None,
          status_code=200):
    profile = svc.get_profile(db, user.id)
    if goals_selected is None:
        goals_selected = (profile.goals or "").split(",") if profile and profile.goals else []
    return templates.TemplateResponse(request, "welcome.html", {
        "user": user, "focus": True, "error": error, "form": form, "profile": profile,
        "goals_selected": goals_selected,
        "occupations": OCCUPATIONS, "goals_list": GOALS,
        "limit_now": svc.get_budget(db, user.id, svc.current_month(db, user.id)),
    }, status_code=status_code)


@router.get("/welcome")
def welcome(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _page(request, user, db)


@router.post("/welcome")
async def save(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    form = await request.form()
    try:
        data = parse_setup(form)
    except ValueError as exc:
        return _page(request, user, db, error=str(exc), form=dict(form), goals_selected=form.getlist("goals"),
                     status_code=400)
    limit = data.pop("_limit")
    svc.save_profile(db, user.id, onboarding_done=True, **data)
    if limit > 0:
        svc.set_budget(db, user.id, svc.current_month(db, user.id), limit, {})
    return RedirectResponse("/chat?welcome=1", status_code=303)


@router.post("/welcome/skip")
def skip(user: User = Depends(current_user), db: Session = Depends(get_db)):
    svc.save_profile(db, user.id, onboarding_done=True)
    return RedirectResponse("/chat", status_code=303)
