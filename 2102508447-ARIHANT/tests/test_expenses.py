from datetime import date

import pytest
from sqlalchemy import func, select

from app.models import AuditLog, Expense, Override
from app.services import expenses as svc
from app.services import profile


def add(db, uid, **kw):
    base = dict(amount_paise=45000, category="Dining", kind="want",
                spent_on=date(2026, 11, 5), merchant="Cafe Coffee Day")
    base.update(kw)
    return svc.add_expense(db, uid, **base)


def test_normalise_merchant_strips_noise():
    assert svc.normalise_merchant("  SWIGGY*Order 123 ") == "swiggy order"


def test_add_writes_one_audit_row_with_after(db, make_user):
    u = make_user()
    e = add(db, u.id)
    log = db.scalars(select(AuditLog)).one()
    assert (log.action, log.entity, log.entity_id, log.user_id) == ("create", "expense", e.id, u.id)
    assert log.before is None and log.after["amount_paise"] == 45000


def test_update_audits_before_and_after(db, make_user):
    u = make_user()
    e = add(db, u.id)
    svc.update_expense(db, u.id, e.id, amount_paise=50000)
    log = db.scalars(select(AuditLog).where(AuditLog.action == "update")).one()
    assert log.before["amount_paise"] == 45000 and log.after["amount_paise"] == 50000


def test_delete_audits_and_removes(db, make_user):
    u = make_user()
    e = add(db, u.id)
    svc.delete_expense(db, u.id, e.id)
    assert db.get(Expense, e.id) is None
    log = db.scalars(select(AuditLog).where(AuditLog.action == "delete")).one()
    assert log.before["amount_paise"] == 45000 and log.after is None


@pytest.mark.parametrize("kw", [
    {"amount_paise": 0}, {"amount_paise": -5}, {"category": "Pizza"}, {"kind": "yolo"},
])
def test_invalid_input_rejected_and_nothing_written(db, make_user, kw):
    u = make_user()
    with pytest.raises(ValueError):
        add(db, u.id, **kw)
    assert db.scalar(select(func.count()).select_from(Expense)) == 0
    assert db.scalar(select(func.count()).select_from(AuditLog)) == 0


def test_update_validates_too(db, make_user):
    u = make_user()
    e = add(db, u.id)
    with pytest.raises(ValueError):
        svc.update_expense(db, u.id, e.id, kind="yolo")
    with pytest.raises(ValueError):
        svc.update_expense(db, u.id, e.id, bogus_field=1)


def test_other_users_expense_is_invisible(db, make_user):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    e = add(db, a.id)
    with pytest.raises(LookupError):
        svc.update_expense(db, b.id, e.id, kind="need")
    with pytest.raises(LookupError):
        svc.delete_expense(db, b.id, e.id)
    assert svc.list_expenses(db, b.id) == []
    assert db.get(Expense, e.id).kind == "want"


def test_month_window_respects_month_start_day(db, make_user):
    u = make_user()
    profile.save_profile(db, u.id, month_start_day=25)
    inside = add(db, u.id, spent_on=date(2026, 12, 24))
    outside = add(db, u.id, spent_on=date(2026, 12, 25))
    ids = [e.id for e in svc.list_expenses(db, u.id, month="2026-11")]
    assert inside.id in ids and outside.id not in ids


def test_filters_and_search(db, make_user):
    u = make_user()
    add(db, u.id, category="Groceries", kind="need", merchant="BigBasket")
    add(db, u.id, category="Dining", kind="regret", merchant="Zomato", note="late night")
    assert len(svc.list_expenses(db, u.id, category="Groceries")) == 1
    assert len(svc.list_expenses(db, u.id, kind="regret")) == 1
    assert len(svc.list_expenses(db, u.id, search="LATE")) == 1
    assert len(svc.list_expenses(db, u.id, search="bigbasket")) == 1
    assert len(svc.list_expenses(db, u.id, limit=1)) == 1


def test_changing_kind_upserts_one_override_per_merchant(db, make_user):
    u = make_user()
    e = add(db, u.id, merchant="Zomato", kind="want")
    svc.update_expense(db, u.id, e.id, kind="regret")
    svc.update_expense(db, u.id, e.id, kind="need")
    o = db.scalars(select(Override)).one()
    assert (o.merchant_key, o.kind, o.category) == ("zomato", "need", "Dining")


def test_override_not_created_without_merchant_or_kind_change(db, make_user):
    u = make_user()
    e = add(db, u.id, merchant=None)
    svc.update_expense(db, u.id, e.id, kind="need")
    f = add(db, u.id)
    svc.update_expense(db, u.id, f.id, note="same kind")
    assert db.scalar(select(func.count()).select_from(Override)) == 0
