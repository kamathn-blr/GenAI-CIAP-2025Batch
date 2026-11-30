from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.categories import KINDS
from app.models import Expense
from app.money import format_inr
from app.periods import day_label, month_range
from app.services.profile import get_budget, get_profile

WARN_AT = 80.0


@dataclass
class KindShare:
    paise: int
    pct: float


@dataclass
class CategoryUsage:
    category: str
    spent_paise: int
    limit_paise: int | None
    used_pct: float | None


@dataclass
class MonthSummary:
    month: str
    start: date
    end: date
    spent_paise: int
    budget_paise: int | None
    remaining_paise: int | None
    used_pct: float | None
    days_left: int
    per_day_left_paise: int | None
    by_kind: dict[str, KindShare]
    by_category: list[CategoryUsage]
    warnings: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)

    def as_dict(self) -> dict:
        def money(p):
            return None if p is None else format_inr(p)

        return {
            "month": self.month,
            "period_start": self.start.isoformat(),
            "period_end_exclusive": self.end.isoformat(),
            "spent_paise": self.spent_paise, "spent": money(self.spent_paise),
            "budget_paise": self.budget_paise, "budget": money(self.budget_paise),
            "remaining_paise": self.remaining_paise, "remaining": money(self.remaining_paise),
            "used_pct": self.used_pct,
            "days_left": self.days_left,
            "per_day_left_paise": self.per_day_left_paise,
            "per_day_left": money(self.per_day_left_paise),
            "by_kind": {k: {"paise": v.paise, "amount": format_inr(v.paise), "pct": v.pct}
                        for k, v in self.by_kind.items()},
            "by_category": [
                {"category": c.category, "spent_paise": c.spent_paise,
                 "spent": format_inr(c.spent_paise), "limit_paise": c.limit_paise,
                 "limit": money(c.limit_paise), "used_pct": c.used_pct}
                for c in self.by_category],
            "warnings": self.warnings,
            "missing": self.missing,
        }


def _pct(part: int, whole: int) -> float:
    return round(part * 100 / whole, 1) if whole else 0.0


def month_summary(db: Session, user_id: int, month: str, today: date) -> MonthSummary:
    profile = get_profile(db, user_id)
    start, end = month_range(month, profile.month_start_day if profile else 1)
    rows = db.execute(
        select(Expense.category, Expense.kind, func.sum(Expense.amount_paise))
        .where(Expense.user_id == user_id, Expense.spent_on >= start, Expense.spent_on < end)
        .group_by(Expense.category, Expense.kind)
    ).all()
    spent = sum(r[2] for r in rows)
    kind_paise = {k: 0 for k in KINDS}
    cat_paise: dict[str, int] = {}
    for cat, kind, amount in rows:
        kind_paise[kind] = kind_paise.get(kind, 0) + amount
        cat_paise[cat] = cat_paise.get(cat, 0) + amount

    budget = get_budget(db, user_id, month)
    limits = {l.category: l.limit_paise for l in budget.limits} if budget else {}
    budget_paise = budget.total_limit_paise if budget and budget.total_limit_paise > 0 else None

    missing = []
    if profile is None:
        missing.append("profile")
    if budget_paise is None:
        missing.append("budget")

    days_left = max(0, (end - max(today, start)).days)
    remaining = None if budget_paise is None else budget_paise - spent
    per_day = None
    if remaining is not None and days_left > 0:
        per_day = max(0, remaining) // days_left

    categories = sorted(set(cat_paise) | set(limits))
    by_category = []
    for cat in categories:
        limit = limits.get(cat)
        by_category.append(CategoryUsage(
            cat, cat_paise.get(cat, 0), limit,
            _pct(cat_paise.get(cat, 0), limit) if limit else None))
    by_category.sort(key=lambda c: -c.spent_paise)

    warnings = []
    for c in by_category:
        if c.used_pct is None:
            continue
        if c.used_pct >= 100:
            over = c.spent_paise - c.limit_paise
            warnings.append(f"{c.category} is over its {format_inr(c.limit_paise)} limit "
                            f"by {format_inr(over)}.")
        elif c.used_pct >= WARN_AT:
            warnings.append(f"{c.category} has used {c.used_pct}% of its "
                            f"{format_inr(c.limit_paise)} limit.")
    used_pct = None if budget_paise is None else _pct(spent, budget_paise)
    if used_pct is not None:
        if used_pct > 100:
            warnings.append(f"You are over this period's budget by "
                            f"{format_inr(spent - budget_paise)}.")
        elif used_pct >= WARN_AT:
            warnings.append(f"You have used {used_pct}% of this period's budget.")

    return MonthSummary(
        month=month, start=start, end=end, spent_paise=spent, budget_paise=budget_paise,
        remaining_paise=remaining, used_pct=used_pct, days_left=days_left,
        per_day_left_paise=per_day,
        by_kind={k: KindShare(v, _pct(v, spent)) for k, v in kind_paise.items()},
        by_category=by_category, warnings=warnings, missing=missing)


def daily_spend(db: Session, user_id: int, month: str, today: date) -> list[dict]:
    """One entry per day of the period: what was spent that day (drives the Dashboard's day strip)."""
    from datetime import timedelta

    profile = get_profile(db, user_id)
    start, end = month_range(month, profile.month_start_day if profile else 1)
    rows = db.execute(
        select(Expense.spent_on, func.sum(Expense.amount_paise))
        .where(Expense.user_id == user_id, Expense.spent_on >= start, Expense.spent_on < end)
        .group_by(Expense.spent_on)
    ).all()
    totals = {d: int(total) for d, total in rows}
    days, d = [], start
    while d < end:
        paise = totals.get(d, 0)
        days.append({"date": d.isoformat(), "day": d.day, "label": day_label(d), "paise": paise,
                     "spent": format_inr(paise),
                     "today": d == today, "future": d > today})
        d += timedelta(days=1)
    return days
