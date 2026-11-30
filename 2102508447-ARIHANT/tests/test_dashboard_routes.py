from sqlalchemy import select

from app.models import User
from app.periods import today_for
from app.services import expenses, profile
from tests.helpers import sign_up


def test_dashboard_requires_login(client):
    r = client.get("/dashboard", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/login"


def test_new_user_is_asked_to_set_a_budget(client):
    sign_up(client)
    page = client.get("/dashboard").text
    assert "Finish your setup" in page


def test_dashboard_shows_real_numbers(client, db):
    sign_up(client)
    uid = db.scalars(select(User)).one().id
    today = today_for()
    profile.save_profile(db, uid, monthly_income_paise=5000000)
    month = profile.current_month(db, uid)
    profile.set_budget(db, uid, month, 3000000, {})
    expenses.add_expense(db, uid, amount_paise=1920000, category="Rent", kind="need",
                         spent_on=today, merchant="Landlord")
    page = client.get("/dashboard").text
    assert "₹19,200" in page and "₹10,800" in page and "64.0%" in page
