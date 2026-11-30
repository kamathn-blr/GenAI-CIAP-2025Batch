import json
from datetime import date

from app.services import expenses, profile
from app.services.summary import month_summary

TODAY = date(2026, 11, 7)
RUPEE = 100


def seed(db, uid, with_budget=True):
    profile.save_profile(db, uid, monthly_income_paise=50000 * RUPEE)
    if with_budget:
        profile.set_budget(db, uid, "2026-11", 30000 * RUPEE, {"Dining": 5000 * RUPEE},
                           today=TODAY)
    rows = [("Rent", "need", 10000), ("Groceries", "need", 2000), ("Dining", "want", 3500),
            ("Dining", "regret", 600), ("Shopping", "want", 3100)]
    for cat, kind, rupees in rows:
        expenses.add_expense(db, uid, amount_paise=rupees * RUPEE, category=cat, kind=kind,
                             spent_on=date(2026, 11, 3), merchant=cat)


def test_totals_remaining_and_percentages(db, make_user):
    u = make_user()
    seed(db, u.id)
    s = month_summary(db, u.id, "2026-11", TODAY)
    assert s.spent_paise == 19200 * RUPEE
    assert s.budget_paise == 30000 * RUPEE
    assert s.remaining_paise == 10800 * RUPEE
    assert s.used_pct == 64.0
    assert s.missing == []


def test_per_day_left_uses_days_left_in_period(db, make_user):
    u = make_user()
    seed(db, u.id)
    s = month_summary(db, u.id, "2026-11", TODAY)
    assert s.days_left == 24
    assert s.per_day_left_paise == s.remaining_paise // 24 == 450 * RUPEE


def test_kind_split_adds_to_one_hundred(db, make_user):
    u = make_user()
    seed(db, u.id)
    s = month_summary(db, u.id, "2026-11", TODAY)
    assert s.by_kind["need"].paise == 12000 * RUPEE and s.by_kind["need"].pct == 62.5
    assert s.by_kind["regret"].pct == 3.1 and s.by_kind["want"].pct == 34.4
    assert abs(sum(k.pct for k in s.by_kind.values()) - 100) <= 0.1


def test_category_near_limit_warns_by_name(db, make_user):
    u = make_user()
    seed(db, u.id)
    s = month_summary(db, u.id, "2026-11", TODAY)
    dining = next(c for c in s.by_category if c.category == "Dining")
    assert dining.used_pct == 82.0 and dining.limit_paise == 5000 * RUPEE
    assert any("Dining" in w for w in s.warnings)
    assert not any("budget" in w.lower() and "64" in w for w in s.warnings)


def test_no_budget_means_missing_and_no_remaining(db, make_user):
    u = make_user()
    seed(db, u.id, with_budget=False)
    s = month_summary(db, u.id, "2026-11", TODAY)
    assert s.missing == ["budget"]
    assert s.remaining_paise is None and s.per_day_left_paise is None
    assert s.spent_paise == 19200 * RUPEE


def test_no_profile_is_reported_missing(db, make_user):
    s = month_summary(db, make_user().id, "2026-11", TODAY)
    assert "profile" in s.missing and "budget" in s.missing


def test_empty_month_has_zeros_and_no_division_error(db, make_user):
    u = make_user()
    profile.save_profile(db, u.id)
    profile.set_budget(db, u.id, "2026-11", 1000 * RUPEE, {}, today=TODAY)
    s = month_summary(db, u.id, "2026-11", TODAY)
    assert s.spent_paise == 0 and s.used_pct == 0.0
    assert all(k.pct == 0 for k in s.by_kind.values())


def test_overspend_clamps_per_day_and_warns(db, make_user):
    u = make_user()
    profile.save_profile(db, u.id)
    profile.set_budget(db, u.id, "2026-11", 1000 * RUPEE, {}, today=TODAY)
    expenses.add_expense(db, u.id, amount_paise=1500 * RUPEE, category="Shopping", kind="want",
                         spent_on=TODAY)
    s = month_summary(db, u.id, "2026-11", TODAY)
    assert s.remaining_paise == -500 * RUPEE and s.per_day_left_paise == 0
    assert any("over" in w.lower() for w in s.warnings)


def test_after_period_end_has_no_days_left(db, make_user):
    u = make_user()
    seed(db, u.id)
    s = month_summary(db, u.id, "2026-11", date(2026, 12, 5))
    assert s.days_left == 0 and s.per_day_left_paise is None


def test_other_users_spending_is_excluded(db, make_user):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    seed(db, a.id)
    seed(db, b.id)
    assert month_summary(db, a.id, "2026-11", TODAY).spent_paise == 19200 * RUPEE


def test_as_dict_is_json_ready_with_formatted_rupees(db, make_user):
    u = make_user()
    seed(db, u.id)
    d = month_summary(db, u.id, "2026-11", TODAY).as_dict()
    text = json.dumps(d, ensure_ascii=False)
    assert "₹10,800" in text and "₹19,200" in text
    assert d["spent_paise"] == 19200 * RUPEE
