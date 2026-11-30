"""One-click sample month, and its clean removal."""
from datetime import date

import pytest
from sqlalchemy import func, select

from app.models import AuditLog, Budget, Expense, User
from app.services import expenses, profile
from app.services.sample import load_sample_data, remove_sample_data, sample_state
from tests.helpers import sign_up

TODAY = date(2026, 11, 20)


def user(db, email="a@example.com"):
    u = User(email=email, password_hash="x")
    db.add(u)
    db.commit()
    return u


def count(db, uid, source=None):
    q = select(func.count()).select_from(Expense).where(Expense.user_id == uid)
    if source:
        q = q.where(Expense.source == source)
    return db.scalar(q)


def test_loads_a_realistic_month_tagged_as_sample(db):
    u = user(db)
    n = load_sample_data(db, u.id, TODAY)
    assert n >= 12 and count(db, u.id, "sample") == n and count(db, u.id) == n
    assert all(date(2026, 11, 1) <= e.spent_on <= TODAY for e in db.scalars(select(Expense)))
    kinds = {e.kind for e in db.scalars(select(Expense))}
    assert kinds == {"need", "want", "regret"}
    assert db.scalars(select(Budget).where(Budget.user_id == u.id)).one().total_limit_paise > 0
    assert profile.get_profile(db, u.id).onboarding_done is True


def test_dates_never_land_in_the_future_on_the_first_day_of_the_period(db):
    u = user(db)
    load_sample_data(db, u.id, date(2026, 11, 1))
    assert all(e.spent_on == date(2026, 11, 1) for e in db.scalars(select(Expense)))


def test_refuses_when_the_account_already_has_real_expenses(db):
    u = user(db)
    expenses.add_expense(db, u.id, amount_paise=100, category="Dining", kind="want", spent_on=TODAY, merchant="Real")
    with pytest.raises(ValueError):
        load_sample_data(db, u.id, TODAY)
    assert count(db, u.id) == 1


def test_loading_twice_does_not_duplicate(db):
    u = user(db)
    first = load_sample_data(db, u.id, TODAY)
    with pytest.raises(ValueError):
        load_sample_data(db, u.id, TODAY)
    assert count(db, u.id) == first


def test_existing_profile_and_budget_are_not_overwritten(db):
    u = user(db)
    profile.save_profile(db, u.id, display_name="Asha", monthly_income_paise=99_000_00, background="Keep me")
    profile.set_budget(db, u.id, profile.current_month(db, u.id, TODAY), 77_000_00, {}, today=TODAY)
    load_sample_data(db, u.id, TODAY)
    p = profile.get_profile(db, u.id)
    assert (p.display_name, p.monthly_income_paise, p.background) == ("Asha", 99_000_00, "Keep me")
    assert db.scalars(select(Budget).where(Budget.user_id == u.id)).one().total_limit_paise == 77_000_00


def test_removal_deletes_only_sample_rows_and_keeps_real_ones(db):
    u = user(db)
    load_sample_data(db, u.id, TODAY)
    real = expenses.add_expense(db, u.id, amount_paise=500, category="Dining", kind="want", spent_on=TODAY, merchant="Mine")
    removed = remove_sample_data(db, u.id)
    assert removed >= 12 and count(db, u.id) == 1 and db.get(Expense, real.id) is not None
    assert remove_sample_data(db, u.id) == 0


def test_removal_is_audited(db):
    u = user(db)
    load_sample_data(db, u.id, TODAY)
    remove_sample_data(db, u.id)
    deletes = db.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.user_id == u.id, AuditLog.action == "delete"))
    assert deletes >= 12


def test_never_touches_another_users_data(db):
    a, b = user(db, "a@example.com"), user(db, "b@example.com")
    load_sample_data(db, b.id, TODAY)
    before = count(db, b.id)
    load_sample_data(db, a.id, TODAY)
    remove_sample_data(db, a.id)
    assert count(db, b.id) == before and count(db, a.id) == 0


def test_state_describes_the_account(db):
    u = user(db)
    assert sample_state(db, u.id) == "empty"
    load_sample_data(db, u.id, TODAY)
    assert sample_state(db, u.id) == "sample"
    expenses.add_expense(db, u.id, amount_paise=500, category="Dining", kind="want", spent_on=TODAY, merchant="Mine")
    assert sample_state(db, u.id) == "mixed"
    remove_sample_data(db, u.id)
    assert sample_state(db, u.id) == "real"


# ---------------- through the web
def test_routes_load_then_remove(client, db):
    sign_up(client)
    r = client.post("/sample/load", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/dashboard"
    assert "₹" in client.get("/dashboard").text and "sample data" in client.get("/settings").text.lower()
    assert db.scalar(select(func.count()).select_from(Expense)) >= 12
    r = client.post("/sample/remove", follow_redirects=False)
    assert r.status_code == 303 and db.scalar(select(func.count()).select_from(Expense)) == 0


def test_double_click_on_load_is_harmless(client, db):
    sign_up(client)
    client.post("/sample/load")
    n = db.scalar(select(func.count()).select_from(Expense))
    assert client.post("/sample/load", follow_redirects=False).status_code == 303
    assert db.scalar(select(func.count()).select_from(Expense)) == n


def test_sample_routes_require_login_and_block_cross_site(client):
    assert client.post("/sample/load").status_code == 401 and client.post("/sample/remove").status_code == 401
    sign_up(client)
    assert client.post("/sample/load", headers={"origin": "https://evil.example"}).status_code == 403


def test_empty_dashboard_offers_the_sample_and_a_full_one_does_not(client):
    sign_up(client)
    assert "Load sample data" in client.get("/dashboard").text
    client.post("/sample/load")
    assert "Load sample data" not in client.get("/dashboard").text
