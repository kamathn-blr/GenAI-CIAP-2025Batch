"""Create demo accounts with realistic Indian spending for the current budget period.

Usage:
    DEMO_PASSWORD=... python scripts/seed_demo.py --email demo@example.com
Creates the demo user plus a second user (friend@example.com) for the isolation demo.
Safe to re-run: existing demo users are left untouched.
"""
from __future__ import annotations

import argparse
import os
import sys
from datetime import timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app.db import get_db, get_engine  # noqa: E402
from app.models import User  # noqa: E402
from app.periods import today_for  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.services import expenses, profile  # noqa: E402

R = 100
DEMO_ROWS = [  # description/merchant, rupees, category, kind, reason
    ("Rent", 12000, "Rent", "need", "Housing is essential"),
    ("BigBasket groceries", 1850, "Groceries", "need", "Basic groceries"),
    ("Airtel recharge", 599, "Utilities", "need", "Phone is essential"),
    ("Metro card top-up", 500, "Transport", "need", "Commute to work"),
    ("Swiggy dinner", 420, "Dining", "want", "Ordering food is a comfort"),
    ("Zomato lunch", 380, "Dining", "want", "Eating out"),
    ("Starbucks coffee", 340, "Dining", "want", "Café treat"),
    ("Cafe with friends", 1150, "Dining", "want", "Social outing"),
    ("Netflix", 649, "Subscriptions", "regret", "Paying for something you barely use"),
    ("Myntra jacket", 3200, "Shopping", "want", "Clothing beyond basics"),
    ("Uber to office", 260, "Transport", "need", "Commute"),
    ("Pharmacy", 310, "Health", "need", "Medicines"),
    ("Movie tickets", 700, "Entertainment", "want", "Entertainment"),
    ("DMart groceries", 1420, "Groceries", "need", "Basic groceries"),
    ("Electricity bill", 1180, "Utilities", "need", "Essential bill"),
    ("Swiggy Instamart snacks", 560, "Groceries", "want", "Snacks beyond basics"),
    ("Ola auto", 140, "Transport", "need", "Commute"),
    ("Udemy course", 499, "Education", "need", "Skill building"),
    ("Dominos pizza", 520, "Dining", "want", "Takeaway"),
    ("Gym membership", 1500, "Health", "need", "Health"),
    ("Amazon headphones", 1799, "Shopping", "want", "Gadget"),
    ("Chai and snacks", 120, "Dining", "want", "Small treat"),
    ("Zepto vegetables", 640, "Groceries", "need", "Basic groceries"),
    ("Credit card late fee", 750, "EMI & Loans", "regret", "A late fee buys nothing"),
    ("Petrol", 900, "Transport", "need", "Commute"),
]


def seed_user(db, email: str, password: str, name: str, background: str, income: int,
              budget: int, rows) -> None:
    if db.scalar(select(User).where(User.email == email)):
        print(f"{email}: already exists, skipped")
        return
    user = User(email=email, password_hash=hash_password(password))
    db.add(user)
    db.commit()
    today = today_for()
    profile.save_profile(db, user.id, onboarding_done=True, display_name=name, background=background,
                         monthly_income_paise=income * R, fixed_costs_paise=income * R // 3,
                         savings_goal_paise=income * R // 10)
    month = profile.current_month(db, user.id, today)
    profile.set_budget(db, user.id, month, budget * R,
                       {"Dining": 3500 * R, "Shopping": 6000 * R, "Groceries": 5000 * R})
    start, _ = __import__("app.periods", fromlist=["month_range"]).month_range(month, 1)
    elapsed = max(1, (today - start).days + 1)
    for i, (desc, rupees, category, kind, reason) in enumerate(rows):
        expenses.add_expense(
            db, user.id, amount_paise=rupees * R, category=category, kind=kind,
            spent_on=start + timedelta(days=i % elapsed), merchant=desc, note=desc,
            kind_reason=reason, kind_confidence=0.9, source="manual")
    print(f"{email}: created with {len(rows)} expenses")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--email", default="demo@example.com")
    ap.add_argument("--password", default=os.environ.get("DEMO_PASSWORD"))
    args = ap.parse_args()
    if not args.password:
        sys.exit("Set DEMO_PASSWORD or pass --password")
    get_engine()
    db = next(get_db())
    seed_user(db, args.email, args.password, "Asha",
              "Software trainee in Pune, shares a flat, saving for a laptop", 50000, 40000,
              DEMO_ROWS)
    seed_user(db, "friend@example.com", args.password, "Ravi",
              "Teacher in Jaipur, supports parents", 38000, 25000,
              [("Rent", 9000, "Rent", "need", "Housing is essential"),
               ("Kirana store", 2100, "Groceries", "need", "Basic groceries"),
               ("Pizza night", 800, "Dining", "want", "Eating out")])


if __name__ == "__main__":
    main()
