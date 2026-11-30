from datetime import date

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models import Budget, Expense, Profile, User


def test_user_profile_and_expense_round_trip(db, make_user):
    user = make_user()
    db.add(Profile(user_id=user.id, monthly_income_paise=5000000, month_start_day=1))
    db.add(
        Expense(
            user_id=user.id, amount_paise=45000, category="Dining", kind="want",
            spent_on=date(2026, 11, 5), source="chat",
        )
    )
    db.commit()
    got = db.scalars(select(Expense).where(Expense.user_id == user.id)).one()
    assert got.amount_paise == 45000 and got.kind == "want"
    assert db.get(Profile, user.id).timezone == "Asia/Kolkata"


def test_budget_is_unique_per_user_and_month(db, make_user):
    user = make_user()
    db.add(Budget(user_id=user.id, month="2026-11", total_limit_paise=3000000))
    db.commit()
    db.add(Budget(user_id=user.id, month="2026-11", total_limit_paise=1))
    with pytest.raises(IntegrityError):
        db.commit()


def test_email_is_unique(db, make_user):
    make_user("dup@example.com")
    with pytest.raises(IntegrityError):
        make_user("dup@example.com")


def test_deleting_one_user_leaves_the_other_users_rows(db, make_user):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    for u in (a, b):
        db.add(Expense(user_id=u.id, amount_paise=100, category="Other", kind="want",
                       spent_on=date(2026, 11, 1), source="manual"))
    db.commit()
    db.delete(a)
    db.commit()
    rows = db.scalars(select(Expense)).all()
    assert [r.user_id for r in rows] == [b.id]


def test_postgres_engine_disables_prepared_statements_for_poolers(monkeypatch):
    import app.db as dbmod

    seen = {}
    monkeypatch.setattr(dbmod, "create_engine", lambda url, **kw: seen.update(url=url, **kw))
    dbmod.make_engine("postgres://u:p@host:6543/postgres")
    assert seen["url"].startswith("postgresql+psycopg://")
    assert seen["connect_args"]["prepare_threshold"] is None
