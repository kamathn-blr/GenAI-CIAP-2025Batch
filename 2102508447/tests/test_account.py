from datetime import date

from sqlalchemy import func, select

from app.models import CategoryLimit, Expense, User
from app.services import account, profile


def seed(db, user):
    profile.save_profile(db, user.id, monthly_income_paise=100)
    profile.set_budget(db, user.id, "2099-01", 1000, {"Dining": 10}, today=date(2026, 11, 7))
    db.add(Expense(user_id=user.id, amount_paise=500, category="Dining", kind="want",
                   spent_on=date(2026, 11, 1), source="manual"))
    db.commit()


def test_export_contains_only_that_users_rows_and_no_password_hash(db, make_user):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    seed(db, a)
    seed(db, b)
    data = account.export_user_data(db, a.id)
    assert data["user"]["email"] == "a@example.com"
    assert len(data["expenses"]) == 1
    assert "password_hash" not in str(data)
    assert "b@example.com" not in str(data)


def test_delete_removes_everything_for_one_user_only(db, make_user):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    seed(db, a)
    seed(db, b)
    account.delete_user_data(db, a.id)
    assert db.get(User, a.id) is None
    assert db.scalar(select(func.count()).select_from(Expense)) == 1
    assert db.scalar(select(func.count()).select_from(CategoryLimit)) == 1
    assert db.get(User, b.id) is not None
