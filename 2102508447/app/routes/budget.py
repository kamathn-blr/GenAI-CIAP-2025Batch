from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.categories import CATEGORIES
from app.db import get_db
from app.models import User
from app.money import to_paise
from app.onboarding import GOALS, OCCUPATIONS, OCCUPATION_LABELS, clean_goals
from app.security import current_user
from app.services import profile as svc
from app.templating import templates

router = APIRouter()


def rupees_input(paise: int | None) -> str:
    if not paise:
        return ""
    value = (Decimal(paise) / 100).normalize()
    return format(value, "f")


templates.env.filters["rupees_input"] = rupees_input


def _render(request, user, db, *, error=None, form=None, status_code=200, saved=False, goals_selected=None):
    month = svc.current_month(db, user.id)
    budget = svc.get_budget(db, user.id, month)
    return templates.TemplateResponse(request, "budget.html", {
        "user": user, "active": "budget", "profile": svc.get_profile(db, user.id),
        "budget": budget, "month": month, "categories": CATEGORIES, "error": error,
        "form": form, "saved": saved, "occupations": OCCUPATIONS, "goals_list": GOALS,
        "goals_selected": goals_selected if goals_selected is not None
        else ((profile_row.goals or "").split(",") if (profile_row := svc.get_profile(db, user.id)) and profile_row.goals else []),
        "limits": {l.category: l.limit_paise for l in budget.limits} if budget else {},
    }, status_code=status_code)


def _amount(form, key: str) -> int:
    raw = str(form.get(key, "")).strip()
    if not raw:
        return 0
    try:
        return to_paise(raw)
    except ValueError as exc:
        raise ValueError(f"'{raw}' is not a valid amount.") from exc


@router.get("/budget")
def budget_page(request: Request, saved: int = 0, user: User = Depends(current_user),
                db: Session = Depends(get_db)):
    return _render(request, user, db, saved=bool(saved))


@router.post("/budget")
async def save_budget(request: Request, user: User = Depends(current_user),
                      db: Session = Depends(get_db)):
    form = await request.form()
    try:
        try:
            start_day = int(str(form.get("month_start_day", "1")) or 1)
        except ValueError as exc:
            raise ValueError("Month start day must be a number between 1 and 28.") from exc
        # parse and validate EVERYTHING before the first write, so a bad field changes nothing
        income, fixed, goal = (_amount(form, k) for k in ("monthly_income", "fixed_costs", "savings_goal"))
        total = _amount(form, "total_limit")
        limits = {c: _amount(form, f"limit_{c}") for c in CATEGORIES}
        if min([income, fixed, goal, total, *limits.values()]) < 0:
            raise ValueError("Amounts cannot be negative.")
        occupation = str(form.get("occupation", "")).strip() or None
        if occupation is not None and occupation not in OCCUPATION_LABELS:
            raise ValueError("Pick what you do from the list.")
        goals = clean_goals(form.getlist("goals"))
        svc.save_profile(
            db, user.id, occupation=occupation, goals=goals, onboarding_done=True,
            display_name=str(form.get("display_name", "")).strip()[:100] or None,
            background=str(form.get("background", "")).strip()[:1000] or None,
            monthly_income_paise=income,
            fixed_costs_paise=fixed,
            savings_goal_paise=goal,
            month_start_day=start_day,
        )
        svc.set_budget(db, user.id, svc.current_month(db, user.id), total, limits)
    except ValueError as exc:
        db.rollback()
        return _render(request, user, db, error=str(exc), form=dict(form), status_code=400,
                       goals_selected=form.getlist("goals"))
    return RedirectResponse("/budget?saved=1", status_code=303)
