from datetime import date

from app.models import User
from app.services import expenses, profile
from app.services.summary import daily_spend

TODAY = date(2026, 11, 7)


def user(db, email="a@example.com"):
    u = User(email=email, password_hash="x")
    db.add(u)
    db.commit()
    return u


def add(db, u, amount, day, merchant="x"):
    expenses.add_expense(db, u.id, amount_paise=amount, category="Dining", kind="want",
                         spent_on=date(2026, 11, day), merchant=merchant)


def test_one_entry_per_day_of_the_period_with_totals(db):
    u = user(db)
    add(db, u, 10000, 3)
    add(db, u, 5000, 3)
    add(db, u, 7000, 7)
    days = daily_spend(db, u.id, "2026-11", TODAY)
    assert len(days) == 30 and days[0]["date"] == "2026-11-01" and days[-1]["date"] == "2026-11-30"
    assert days[2]["paise"] == 15000 and days[6]["paise"] == 7000 and days[0]["paise"] == 0
    assert [d["day"] for d in days][:3] == [1, 2, 3]


def test_today_and_future_days_are_marked(db):
    u = user(db)
    days = daily_spend(db, u.id, "2026-11", TODAY)
    assert [d["today"] for d in days].count(True) == 1 and days[6]["today"]
    assert days[7]["future"] and not days[6]["future"] and not days[0]["future"]


def test_custom_month_start_day_shapes_the_period(db):
    u = user(db)
    profile.save_profile(db, u.id, month_start_day=15)
    days = daily_spend(db, u.id, "2026-11", date(2026, 11, 20))
    assert days[0]["date"] == "2026-11-15" and days[-1]["date"] == "2026-12-14" and len(days) == 30


def test_never_includes_another_users_spending(db):
    a, b = user(db, "a@example.com"), user(db, "b@example.com")
    add(db, b, 99999900, 5, "ZebraCorp")
    assert sum(d["paise"] for d in daily_spend(db, a.id, "2026-11", TODAY)) == 0


def test_money_text_is_formatted(db):
    u = user(db)
    add(db, u, 150000, 2)
    assert daily_spend(db, u.id, "2026-11", TODAY)[1]["spent"] == "₹1,500"


def test_each_day_has_a_readable_label_for_tooltips(db):
    u = user(db)
    days = daily_spend(db, u.id, "2026-11", TODAY)
    assert days[6]["label"] == "Sat 7 Nov" and days[0]["label"] == "Sun 1 Nov"
