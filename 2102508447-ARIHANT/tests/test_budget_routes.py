from datetime import date

from sqlalchemy import select

from app.models import User
from app.periods import month_for
from app.services import profile
from tests.helpers import sign_up

FORM = {
    "display_name": "Asha", "background": "Student in Pune, shares a flat",
    "monthly_income": "50000", "fixed_costs": "15000", "savings_goal": "5000",
    "month_start_day": "1", "total_limit": "30000", "limit_Dining": "5000",
}


def test_budget_page_requires_login(client):
    r = client.get("/budget", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/login"


def test_saving_budget_stores_paise_and_shows_it_again(client, db):
    sign_up(client)
    r = client.post("/budget", data=FORM, follow_redirects=False)
    assert r.status_code == 303
    user = db.scalars(select(User)).one()
    p = profile.get_profile(db, user.id)
    assert p.monthly_income_paise == 5000000 and p.background.startswith("Student")
    month = month_for(date.today(), 1)
    b = profile.get_budget(db, user.id, month)
    assert b.total_limit_paise == 3000000
    page = client.get("/budget").text
    assert "Asha" in page and "30000" in page


def test_invalid_start_day_shows_error(client):
    sign_up(client)
    r = client.post("/budget", data={**FORM, "month_start_day": "30"})
    assert r.status_code == 400 and "start day" in r.text.lower()


def test_garbage_amount_shows_error_not_crash(client):
    sign_up(client)
    r = client.post("/budget", data={**FORM, "monthly_income": "lots"})
    assert r.status_code == 400


def test_export_is_json_without_password_hash(client):
    sign_up(client)
    r = client.get("/settings/export")
    assert r.status_code == 200 and "password_hash" not in r.text
    assert r.json()["user"]["email"] == "a@example.com"


def test_delete_needs_confirmation_word(client, db):
    sign_up(client)
    assert client.post("/settings/delete", data={"confirm": "nope"}).status_code == 400
    assert db.scalars(select(User)).one()
    r = client.post("/settings/delete", data={"confirm": "DELETE"}, follow_redirects=False)
    assert r.status_code == 303
    assert db.scalars(select(User)).all() == []
