from datetime import date

import pytest

from app.services import profile as svc

TODAY = date(2026, 11, 7)


def test_save_profile_creates_then_updates(db, make_user):
    u = make_user()
    svc.save_profile(db, u.id, monthly_income_paise=5000000, month_start_day=1)
    svc.save_profile(db, u.id, fixed_costs_paise=1500000)
    p = svc.get_profile(db, u.id)
    assert p.monthly_income_paise == 5000000 and p.fixed_costs_paise == 1500000


@pytest.mark.parametrize("day", [0, 29, -1])
def test_invalid_month_start_day_rejected(db, make_user, day):
    with pytest.raises(ValueError):
        svc.save_profile(db, make_user().id, month_start_day=day)


def test_negative_amounts_rejected(db, make_user):
    with pytest.raises(ValueError):
        svc.save_profile(db, make_user().id, monthly_income_paise=-1)


def test_get_profile_none_when_missing(db, make_user):
    assert svc.get_profile(db, make_user().id) is None


def test_new_month_copies_last_months_budget(db, make_user):
    u = make_user()
    svc.set_budget(db, u.id, "2026-10", 3000000, {"Dining": 500000}, today=date(2026, 10, 5))
    nov = svc.get_budget(db, u.id, "2026-11")
    assert nov.total_limit_paise == 3000000
    assert {l.category: l.limit_paise for l in nov.limits} == {"Dining": 500000}
    assert svc.get_budget(db, u.id, "2026-11").id == nov.id  # persisted once


def test_get_budget_none_when_nothing_earlier(db, make_user):
    assert svc.get_budget(db, make_user().id, "2026-11") is None


def test_changing_current_month_does_not_alter_previous(db, make_user):
    u = make_user()
    svc.set_budget(db, u.id, "2026-10", 3000000, {}, today=date(2026, 10, 5))
    svc.set_budget(db, u.id, "2026-11", 2500000, {"Dining": 100}, today=TODAY)
    assert svc.get_budget(db, u.id, "2026-10").total_limit_paise == 3000000


def test_editing_a_past_month_raises(db, make_user):
    u = make_user()
    with pytest.raises(ValueError):
        svc.set_budget(db, u.id, "2026-10", 1000, {}, today=TODAY)


def test_future_month_allowed(db, make_user):
    b = svc.set_budget(db, make_user().id, "2027-01", 1000, {}, today=TODAY)
    assert b.month == "2027-01"


def test_set_budget_replaces_limits_and_validates(db, make_user):
    u = make_user()
    svc.set_budget(db, u.id, "2026-11", 1000, {"Dining": 1, "Rent": 2}, today=TODAY)
    b = svc.set_budget(db, u.id, "2026-11", 2000, {"Dining": 5}, today=TODAY)
    assert {l.category: l.limit_paise for l in b.limits} == {"Dining": 5}
    with pytest.raises(ValueError):
        svc.set_budget(db, u.id, "2026-11", 1, {"Pizza": 1}, today=TODAY)
    with pytest.raises(ValueError):
        svc.set_budget(db, u.id, "2026-11", -1, {}, today=TODAY)


def test_month_start_day_decides_current_month(db, make_user):
    u = make_user()
    svc.save_profile(db, u.id, month_start_day=25)
    assert svc.current_month(db, u.id, date(2026, 12, 10)) == "2026-11"
