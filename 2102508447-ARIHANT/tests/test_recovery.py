from datetime import date, timedelta

import pytest
from sqlalchemy import select

from app.coach import tools
from app.models import RecoveryPlan, User
from app.periods import today_for
from app.services import expenses, profile, recovery
from tests.fakes import FakeLLM
from tests.helpers import sign_up

TODAY = date(2026, 11, 25)
R = 100


def setup_budget(db, uid, today=TODAY, month=None):
    profile.save_profile(db, uid, monthly_income_paise=50000 * R)
    month = month or profile.current_month(db, uid, today)
    profile.set_budget(db, uid, month, 30000 * R, {"Dining": 5000 * R}, today=today)


def spend(db, uid, rupees, category="Dining", kind="want", on=date(2026, 11, 10)):
    return expenses.add_expense(db, uid, amount_paise=rupees * R, category=category, kind=kind,
                                spent_on=on, merchant=category)


def test_overspend_creates_a_proportionate_plan_inside_the_period(db, make_user):
    u = make_user()
    setup_budget(db, u.id)
    spend(db, u.id, 6200)  # Dining ₹1,200 over its ₹5,000 limit, 6 days left
    plan = recovery.propose_plan(db, u.id, TODAY)
    assert plan.category == "Dining" and plan.status == "offered"
    assert plan.daily_cap_paise > 0
    assert TODAY <= plan.start_date <= plan.end_date < date(2026, 12, 1)
    assert "Dining" in plan.summary


def test_bigger_slips_get_firmer_plans(db, make_user):
    light, firm = make_user("a@example.com"), make_user("b@example.com")
    for u, rupees in ((light, 5200), (firm, 9000)):
        setup_budget(db, u.id)
        spend(db, u.id, rupees)
    p_light = recovery.propose_plan(db, light.id, TODAY)
    p_firm = recovery.propose_plan(db, firm.id, TODAY)
    avg = lambda r: r * R // 25
    assert p_light.daily_cap_paise / avg(5200) > p_firm.daily_cap_paise / avg(9000)


def test_no_slip_or_no_budget_means_no_plan(db, make_user):
    u = make_user()
    assert recovery.propose_plan(db, u.id, TODAY) is None
    setup_budget(db, u.id)
    spend(db, u.id, 1000)
    assert recovery.propose_plan(db, u.id, TODAY) is None
    v = make_user("b@example.com")
    profile.save_profile(db, v.id)
    spend(db, v.id, 9000)
    assert recovery.propose_plan(db, v.id, TODAY) is None


def test_recent_regret_triggers_a_short_plan(db, make_user):
    u = make_user()
    setup_budget(db, u.id)
    spend(db, u.id, 3200, "Shopping", "regret", on=TODAY - timedelta(days=1))
    plan = recovery.propose_plan(db, u.id, TODAY)
    assert plan.category == "Shopping"
    assert 3 <= (plan.end_date - plan.start_date).days + 1 <= 5  # plan: 3-5 days by severity


def test_old_regret_does_not_trigger(db, make_user):
    u = make_user()
    setup_budget(db, u.id)
    spend(db, u.id, 3200, "Shopping", "regret", on=TODAY - timedelta(days=10))
    assert recovery.propose_plan(db, u.id, TODAY) is None


def test_open_plan_is_returned_again_not_duplicated(db, make_user):
    u = make_user()
    setup_budget(db, u.id)
    spend(db, u.id, 6200)
    a = recovery.propose_plan(db, u.id, TODAY)
    b = recovery.propose_plan(db, u.id, TODAY)
    assert a.id == b.id and len(db.scalars(select(RecoveryPlan)).all()) == 1


def test_dismissed_plan_is_not_re_offered_straight_away(db, make_user):
    u = make_user()
    setup_budget(db, u.id)
    spend(db, u.id, 6200)
    plan = recovery.propose_plan(db, u.id, TODAY)
    recovery.set_plan_status(db, u.id, plan.id, "dismissed")
    assert recovery.propose_plan(db, u.id, TODAY) is None


def test_accept_adjust_dismiss_and_validation(db, make_user):
    u = make_user()
    setup_budget(db, u.id)
    spend(db, u.id, 6200)
    plan = recovery.propose_plan(db, u.id, TODAY)
    assert recovery.set_plan_status(db, u.id, plan.id, "accepted").status == "accepted"
    adjusted = recovery.set_plan_status(db, u.id, plan.id, "adjusted", daily_cap_paise=20000)
    assert (adjusted.status, adjusted.daily_cap_paise) == ("adjusted", 20000)
    with pytest.raises(ValueError):
        recovery.set_plan_status(db, u.id, plan.id, "adjusted")
    with pytest.raises(ValueError):
        recovery.set_plan_status(db, u.id, plan.id, "completed")


def test_other_users_plan_is_invisible(db, make_user):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    setup_budget(db, a.id)
    spend(db, a.id, 6200)
    plan = recovery.propose_plan(db, a.id, TODAY)
    with pytest.raises(LookupError):
        recovery.set_plan_status(db, b.id, plan.id, "accepted")
    assert recovery.plan_checkin(db, b.id, TODAY) is None


def test_checkin_tracks_spend_against_allowance(db, make_user):
    u = make_user()
    setup_budget(db, u.id)
    spend(db, u.id, 6200)
    plan = recovery.propose_plan(db, u.id, TODAY)
    recovery.set_plan_status(db, u.id, plan.id, "accepted")
    later = TODAY + timedelta(days=1)
    c = recovery.plan_checkin(db, u.id, later)
    assert c.days_elapsed == 2 and c.allowed_paise == plan.daily_cap_paise * 2
    assert c.on_track is True and c.ended is False
    spend(db, u.id, 2000, on=later)
    assert recovery.plan_checkin(db, u.id, later).on_track is False


def test_ended_plan_shows_briefly_then_disappears(db, make_user):
    u = make_user()
    setup_budget(db, u.id)
    spend(db, u.id, 6200)
    plan = recovery.propose_plan(db, u.id, TODAY)
    recovery.set_plan_status(db, u.id, plan.id, "accepted")
    day_after = plan.end_date + timedelta(days=1)
    assert recovery.plan_checkin(db, u.id, day_after).ended is True
    assert recovery.plan_checkin(db, u.id, plan.end_date + timedelta(days=4)) is None


def test_offered_plan_checkin_describes_the_offer_and_dismissed_is_silent(db, make_user):
    u = make_user()
    setup_budget(db, u.id)
    spend(db, u.id, 6200)
    plan = recovery.propose_plan(db, u.id, TODAY)
    c = recovery.plan_checkin(db, u.id, TODAY)
    assert c.status == "offered" and "Dining" in c.message
    recovery.set_plan_status(db, u.id, plan.id, "dismissed")
    assert recovery.plan_checkin(db, u.id, TODAY) is None


def test_tools_propose_and_respond(db, make_user):
    u = make_user()
    setup_budget(db, u.id)
    spend(db, u.id, 6200)
    out = tools.execute_tool(db, u.id, TODAY, FakeLLM(), "propose_recovery_plan", {})
    assert out["plan"]["category"] == "Dining" and out["plan"]["days"] >= 1
    pid = out["plan"]["id"]
    out = tools.execute_tool(db, u.id, TODAY, FakeLLM(), "respond_to_plan",
                             {"plan_id": pid, "status": "adjusted", "daily_cap_text": "rs 100"})
    assert out["plan"]["status"] == "adjusted" and out["plan"]["daily_cap_paise"] == 10000
    bad = tools.execute_tool(db, u.id, TODAY, FakeLLM(), "respond_to_plan",
                             {"plan_id": 9999, "status": "accepted"})
    assert "error" in bad
    none = tools.execute_tool(db, make_user("b@example.com").id, TODAY, FakeLLM(),
                              "propose_recovery_plan", {})
    assert none["plan"] is None and none["reason"]


def make_slip_for_signed_in_user(db):
    uid = db.scalars(select(User)).one().id
    today = today_for()
    profile.save_profile(db, uid, monthly_income_paise=50000 * R)
    profile.set_budget(db, uid, profile.current_month(db, uid, today), 30000 * R,
                       {"Dining": 5000 * R})
    expenses.add_expense(db, uid, amount_paise=6200 * R, category="Dining", kind="want",
                         spent_on=today, merchant="Zomato")
    return uid


def test_banner_appears_on_dashboard_and_chat_and_can_be_accepted(client, db):
    sign_up(client)
    make_slip_for_signed_in_user(db)
    for path in ("/dashboard", "/chat"):
        page = client.get(path).text
        assert "Recovery plan" in page and "Accept" in page and "Dismiss" in page
    plan = db.scalars(select(RecoveryPlan)).one()
    r = client.post(f"/plans/{plan.id}/respond", data={"status": "accepted"},
                    follow_redirects=False)
    assert r.status_code == 303
    db.refresh(plan)
    assert plan.status == "accepted"
    assert "Accept" not in client.get("/dashboard").text


def test_cannot_respond_to_someone_elses_plan(client, db, make_user):
    sign_up(client)
    other = make_user("b@example.com")
    setup_budget(db, other.id, today_for(), profile.current_month(db, other.id, today_for()))
    spend(db, other.id, 6200, on=today_for())
    plan = recovery.propose_plan(db, other.id, today_for())
    assert client.post(f"/plans/{plan.id}/respond", data={"status": "accepted"}).status_code == 404
    assert db.get(RecoveryPlan, plan.id).status == "offered"


def test_daily_cap_is_a_whole_number_of_rupees(db, make_user):
    u = make_user()
    setup_budget(db, u.id)
    expenses.add_expense(db, u.id, amount_paise=620377, category="Dining", kind="want",
                         spent_on=date(2026, 11, 10))
    plan = recovery.propose_plan(db, u.id, TODAY)
    assert plan.daily_cap_paise > 0 and plan.daily_cap_paise % 100 == 0
