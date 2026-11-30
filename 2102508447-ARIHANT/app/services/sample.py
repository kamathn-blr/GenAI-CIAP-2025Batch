"""A one-click sample month so a new account can see the product with data, and remove it cleanly."""
from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Expense
from app.periods import month_range
from app.services import expenses as expense_svc
from app.services import profile as profile_svc

R = 100
# (merchant, rupees, category, kind, reason, day of the period, 0 = first day)
SAMPLE_ROWS = [
    ("Rent", 12000, "Rent", "need", "Housing is essential", 0),
    ("BigBasket groceries", 1850, "Groceries", "need", "Basic groceries", 1),
    ("Airtel recharge", 599, "Utilities", "need", "Phone is essential", 1),
    ("Swiggy dinner", 380, "Dining", "want", "Ordering food is a comfort", 2),
    ("Metro card recharge", 500, "Transport", "need", "Commute to work", 2),
    ("Netflix", 649, "Subscriptions", "want", "Entertainment, not essential", 3),
    ("Zepto vegetables", 620, "Groceries", "need", "Basic groceries", 4),
    ("PVR movie tickets", 520, "Entertainment", "want", "Fine in moderation", 5),
    ("Apollo Pharmacy", 340, "Health", "need", "Medicine", 5),
    ("Myntra jacket", 2499, "Shopping", "want", "Clothing beyond basics", 6),
    ("Zomato lunch", 450, "Dining", "want", "Ordering food is a comfort", 7),
    ("Credit card late fee", 750, "EMI & Loans", "regret", "A late fee buys nothing", 8),
    ("Starbucks", 320, "Dining", "want", "A treat", 9),
    ("Spotify, unused", 119, "Subscriptions", "regret", "Paying for something you don't use", 10),
    ("Amazon earbuds", 1999, "Shopping", "want", "Nice to have", 11),
    ("Uber to office", 220, "Transport", "need", "Commute when the metro is out", 12),
]


def _count(db: Session, user_id: int, source: str | None = None) -> int:
    q = select(func.count()).select_from(Expense).where(Expense.user_id == user_id)
    if source:
        q = q.where(Expense.source == source)
    return db.scalar(q) or 0


def sample_state(db: Session, user_id: int) -> str:
    """'empty' (no expenses), 'sample' (only sample rows), 'mixed' (both) or 'real'."""
    total, sample = _count(db, user_id), _count(db, user_id, "sample")
    if total == 0:
        return "empty"
    if sample == 0:
        return "real"
    return "sample" if sample == total else "mixed"


def load_sample_data(db: Session, user_id: int, today: date) -> int:
    if _count(db, user_id) > 0:
        raise ValueError("Sample data can only be added to an account with no expenses.")
    # fill in a profile and budget only where the person has not set their own
    profile = profile_svc.get_profile(db, user_id)
    if profile is None or not profile.monthly_income_paise:
        profile_svc.save_profile(db, user_id, monthly_income_paise=50000 * R, fixed_costs_paise=16000 * R,
                                 savings_goal_paise=5000 * R)
    profile_svc.save_profile(db, user_id, onboarding_done=True)
    month = profile_svc.current_month(db, user_id, today)
    if profile_svc.get_budget(db, user_id, month) is None:
        profile_svc.set_budget(db, user_id, month, 35000 * R,
                               {"Dining": 3500 * R, "Shopping": 6000 * R, "Groceries": 5000 * R}, today=today)
    start, _ = month_range(month, profile_svc.get_profile(db, user_id).month_start_day)
    elapsed = max(0, (today - start).days)
    for merchant, rupees, category, kind, reason, day in SAMPLE_ROWS:
        when = min(start + timedelta(days=min(day, elapsed)), today)
        expense_svc.add_expense(db, user_id, amount_paise=rupees * R, category=category, kind=kind,
                                spent_on=when, merchant=merchant, kind_reason=reason, source="sample")
    return len(SAMPLE_ROWS)


def remove_sample_data(db: Session, user_id: int) -> int:
    ids = list(db.scalars(select(Expense.id).where(Expense.user_id == user_id, Expense.source == "sample")))
    for expense_id in ids:                       # one by one, so every deletion is audited
        expense_svc.delete_expense(db, user_id, expense_id)
    return len(ids)
