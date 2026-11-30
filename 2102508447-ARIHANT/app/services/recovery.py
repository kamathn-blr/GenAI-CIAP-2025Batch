from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Expense, RecoveryPlan
from app.money import format_inr
from app.services.profile import current_month
from app.services.summary import month_summary

OPEN = ("offered", "accepted", "adjusted")
RESPONSES = ("accepted", "adjusted", "dismissed")
REGRET_WINDOW_DAYS = 3
COOLDOWN_DAYS = 3
ENDED_VISIBLE_DAYS = 2


@dataclass
class PlanCheckin:
    plan_id: int
    status: str
    category: str | None
    cap_paise: int
    start: date
    end: date
    days_elapsed: int
    days_total: int
    spent_paise: int
    allowed_paise: int
    on_track: bool
    ended: bool
    message: str


def _latest_plan(db: Session, user_id: int) -> RecoveryPlan | None:
    return db.scalars(select(RecoveryPlan).where(RecoveryPlan.user_id == user_id)
                      .order_by(RecoveryPlan.id.desc()).limit(1)).first()


def _category_spent(db: Session, user_id: int, category: str | None, start: date,
                    end_inclusive: date) -> int:
    q = select(func.coalesce(func.sum(Expense.amount_paise), 0)).where(
        Expense.user_id == user_id, Expense.spent_on >= start, Expense.spent_on <= end_inclusive)
    if category:
        q = q.where(Expense.category == category)
    return int(db.scalar(q))


def _severity(ratio: float) -> tuple[float, int]:
    """(share of recent daily average allowed, plan length in days)."""
    if ratio < 0.10:
        return 0.75, 3
    if ratio < 0.30:
        return 0.5, 4
    return 0.25, 5


def _find_slip(db: Session, user_id: int, summary, today: date):
    """Return (category, slip_paise, ratio, reason) or None."""
    over = [c for c in summary.by_category if c.limit_paise and c.spent_paise > c.limit_paise]
    if over:
        worst = max(over, key=lambda c: c.spent_paise - c.limit_paise)
        slip = worst.spent_paise - worst.limit_paise
        return (worst.category, slip, slip / worst.limit_paise,
                f"{worst.category} is {format_inr(slip)} over its limit.")
    since = today - timedelta(days=REGRET_WINDOW_DAYS - 1)
    rows = db.execute(
        select(Expense.category, func.sum(Expense.amount_paise))
        .where(Expense.user_id == user_id, Expense.kind == "regret", Expense.spent_on >= since,
               Expense.spent_on <= today)
        .group_by(Expense.category)).all()
    if rows:
        category, amount = max(rows, key=lambda r: r[1])
        return (category, int(amount), int(amount) / summary.budget_paise,
                f"You flagged {format_inr(int(amount))} of {category} as a regret.")
    return None


def propose_plan(db: Session, user_id: int, today: date) -> RecoveryPlan | None:
    latest = _latest_plan(db, user_id)
    if latest and latest.status in OPEN and latest.end_date >= today:
        return latest
    if latest and latest.start_date > today - timedelta(days=COOLDOWN_DAYS):
        return None
    month = current_month(db, user_id, today)
    summary = month_summary(db, user_id, month, today)
    if summary.budget_paise is None or summary.days_left <= 0:
        return None
    slip = _find_slip(db, user_id, summary, today)
    if slip is None:
        return None
    category, _, ratio, reason = slip
    share, length = _severity(ratio)
    days = max(1, min(length, summary.days_left))
    days_elapsed = max(1, (today - summary.start).days + 1)
    cat_total = next((c.spent_paise for c in summary.by_category if c.category == category), 0)
    cap = int(cat_total // days_elapsed * share) // 100 * 100  # whole rupees
    end = today + timedelta(days=days - 1)
    text = (f"{reason} Keep {category} under {format_inr(cap)}/day for {days} "
            f"day{'s' if days != 1 else ''} (until {end.strftime('%d %b')}).")
    plan = RecoveryPlan(user_id=user_id, month=month, start_date=today, end_date=end,
                        category=category, daily_cap_paise=cap, status="offered", summary=text)
    db.add(plan)
    db.commit()
    return plan


def set_plan_status(db: Session, user_id: int, plan_id: int, status: str,
                    daily_cap_paise: int | None = None) -> RecoveryPlan:
    if status not in RESPONSES:
        raise ValueError(f"status must be one of {RESPONSES}")
    plan = db.scalars(select(RecoveryPlan).where(RecoveryPlan.id == plan_id,
                                                 RecoveryPlan.user_id == user_id)).first()
    if plan is None:
        raise LookupError("plan not found")
    if status == "adjusted":
        if daily_cap_paise is None or daily_cap_paise < 0:
            raise ValueError("An adjusted plan needs a daily limit of zero or more.")
        plan.daily_cap_paise = daily_cap_paise
    plan.status = status
    db.commit()
    return plan


def plan_checkin(db: Session, user_id: int, today: date) -> PlanCheckin | None:
    plan = _latest_plan(db, user_id)
    if plan is None or plan.status == "dismissed":
        return None
    ended = today > plan.end_date
    if ended and today > plan.end_date + timedelta(days=ENDED_VISIBLE_DAYS):
        return None
    last = min(today, plan.end_date)
    days_total = (plan.end_date - plan.start_date).days + 1
    days_elapsed = max(0, (last - plan.start_date).days + 1)
    spent = _category_spent(db, user_id, plan.category, plan.start_date, last)
    allowed = plan.daily_cap_paise * days_elapsed
    on_track = spent <= allowed
    cap = format_inr(plan.daily_cap_paise)
    if plan.status == "offered":
        message = f"Recovery plan offered: {plan.summary}"
    elif ended:
        message = (f"Your recovery plan ended: {plan.category} {format_inr(spent)} vs "
                   f"{format_inr(allowed)} allowed. "
                   + ("You stayed on track." if on_track else "You went over, and that's okay: reset tomorrow."))
    else:
        message = (f"Recovery plan: {plan.category} under {cap}/day until "
                   f"{plan.end_date.strftime('%d %b')}. So far {format_inr(spent)} vs "
                   f"{format_inr(allowed)} allowed: {'on track' if on_track else 'over'}.")
    return PlanCheckin(plan.id, plan.status, plan.category, plan.daily_cap_paise, plan.start_date,
                       plan.end_date, days_elapsed, days_total, spent, allowed, on_track, ended,
                       message)
