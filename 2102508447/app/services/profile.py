from __future__ import annotations

from datetime import date

from sqlalchemy.exc import IntegrityError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.categories import CATEGORIES
from app.onboarding import OCCUPATION_LABELS, clean_goals
from app.models import Budget, CategoryLimit, Profile
from app.periods import month_for, today_for

_AMOUNT_FIELDS = ("monthly_income_paise", "fixed_costs_paise", "savings_goal_paise")
_FIELDS = _AMOUNT_FIELDS + ("display_name", "background", "month_start_day", "timezone",
                             "occupation", "goals", "onboarding_done")


def get_profile(db: Session, user_id: int) -> Profile | None:
    return db.get(Profile, user_id)


def save_profile(db: Session, user_id: int, **fields) -> Profile:
    unknown = set(fields) - set(_FIELDS)
    if unknown:
        raise ValueError(f"unknown profile fields: {sorted(unknown)}")
    if "month_start_day" in fields and not 1 <= fields["month_start_day"] <= 28:
        raise ValueError("Month start day must be between 1 and 28.")
    if fields.get("occupation") not in (None, *OCCUPATION_LABELS):
        raise ValueError("Pick what you do from the list.")
    if fields.get("goals") is not None:
        given = fields["goals"]
        keys = given.split(",") if isinstance(given, str) else given
        fields["goals"] = ",".join(clean_goals([k for k in keys if k]))
    for name in _AMOUNT_FIELDS:
        if name in fields and fields[name] < 0:
            raise ValueError("Amounts cannot be negative.")
    profile = db.get(Profile, user_id)
    if profile is None:
        profile = Profile(user_id=user_id, monthly_income_paise=0, fixed_costs_paise=0,
                          savings_goal_paise=0, month_start_day=1, timezone="Asia/Kolkata")
        db.add(profile)
    for key, value in fields.items():
        setattr(profile, key, value)
    db.commit()
    return profile


def current_month(db: Session, user_id: int, today: date | None = None) -> str:
    profile = get_profile(db, user_id)
    start_day = profile.month_start_day if profile else 1
    tz = profile.timezone if profile else "Asia/Kolkata"
    return month_for(today or today_for(tz), start_day)


def _latest_budget_before(db: Session, user_id: int, month: str) -> Budget | None:
    return db.scalars(
        select(Budget).where(Budget.user_id == user_id, Budget.month < month)
        .order_by(Budget.month.desc()).limit(1)
    ).first()


def get_budget(db: Session, user_id: int, month: str) -> Budget | None:
    """Return the month's budget; a missing month starts as a copy of the latest earlier one."""
    budget = db.scalars(
        select(Budget).where(Budget.user_id == user_id, Budget.month == month)
    ).first()
    if budget is not None:
        return budget
    source = _latest_budget_before(db, user_id, month)
    if source is None:
        return None
    budget = Budget(user_id=user_id, month=month, total_limit_paise=source.total_limit_paise)
    budget.limits = [CategoryLimit(category=l.category, limit_paise=l.limit_paise)
                     for l in source.limits]
    if month > current_month(db, user_id):
        return budget          # just looking at a future month: show the carried-over budget, store nothing
    db.add(budget)
    try:
        db.commit()
    except IntegrityError:     # another request created this month's row at the same moment
        db.rollback()
        return db.scalars(select(Budget).where(Budget.user_id == user_id, Budget.month == month)).first()
    return budget


def set_budget(db: Session, user_id: int, month: str, total_limit_paise: int,
               category_limits: dict[str, int], today: date | None = None) -> Budget:
    if month < current_month(db, user_id, today):
        raise ValueError("Past months can't be changed.")
    if total_limit_paise < 0 or any(v < 0 for v in category_limits.values()):
        raise ValueError("Limits cannot be negative.")
    bad = [c for c in category_limits if c not in CATEGORIES]
    if bad:
        raise ValueError(f"Unknown categories: {bad}")
    budget = db.scalars(
        select(Budget).where(Budget.user_id == user_id, Budget.month == month)
    ).first()
    if budget is None:
        budget = Budget(user_id=user_id, month=month)
        db.add(budget)
    budget.total_limit_paise = total_limit_paise
    budget.limits = []
    db.flush()  # delete old rows before inserting new ones (unique budget/category)
    budget.limits = [CategoryLimit(category=c, limit_paise=v)
                     for c, v in category_limits.items() if v > 0]
    db.commit()
    from app.services import webhooks
    webhooks.emit(db, user_id, "budget.updated", {"budget": {
        "month": month, "total_limit_paise": total_limit_paise,
        "category_limits_paise": {c: v for c, v in category_limits.items() if v > 0}}})
    return budget
