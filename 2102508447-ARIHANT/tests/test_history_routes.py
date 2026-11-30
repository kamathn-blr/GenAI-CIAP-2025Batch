from datetime import date

from sqlalchemy import select

from app.models import Expense, Override, User
from app.periods import today_for
from app.services import expenses
from tests.helpers import sign_up


def uid(db, email="a@example.com"):
    return db.scalars(select(User).where(User.email == email)).one().id


def test_history_requires_login(client):
    assert client.get("/history", follow_redirects=False).status_code == 303


def test_history_lists_only_own_expenses(client, db, make_user):
    sign_up(client)
    other = make_user("b@example.com")
    expenses.add_expense(db, uid(db), amount_paise=12300, category="Dining", kind="want",
                         spent_on=today_for(), merchant="MyCafe")
    expenses.add_expense(db, other.id, amount_paise=99900, category="Dining", kind="want",
                         spent_on=today_for(), merchant="TheirCafe")
    page = client.get("/history").text
    assert "MyCafe" in page and "₹123" in page and "TheirCafe" not in page


def test_manual_add_edit_delete_flow(client, db):
    sign_up(client)
    r = client.post("/history/add", data={
        "amount": "450", "category": "Dining", "kind": "want",
        "spent_on": today_for().isoformat(), "merchant": "Zomato", "note": ""},
        follow_redirects=False)
    assert r.status_code == 303
    e = db.scalars(select(Expense)).one()
    assert e.amount_paise == 45000 and e.source == "manual"
    client.post(f"/history/{e.id}/update", data={"category": "Dining", "kind": "regret"})
    db.refresh(e)
    assert e.kind == "regret"
    assert db.scalars(select(Override)).one().merchant_key == "zomato"
    client.post(f"/history/{e.id}/delete")
    assert db.scalars(select(Expense)).all() == []


def test_cannot_touch_another_users_expense(client, db, make_user):
    sign_up(client)
    other = make_user("b@example.com")
    e = expenses.add_expense(db, other.id, amount_paise=100, category="Other", kind="want",
                             spent_on=date(2026, 11, 1))
    assert client.post(f"/history/{e.id}/update",
                       data={"category": "Other", "kind": "need"}).status_code == 404
    assert client.post(f"/history/{e.id}/delete").status_code == 404
    assert db.get(Expense, e.id) is not None


def test_bad_manual_amount_shows_error(client):
    sign_up(client)
    r = client.post("/history/add", data={
        "amount": "0", "category": "Dining", "kind": "want",
        "spent_on": today_for().isoformat()})
    assert r.status_code == 400
