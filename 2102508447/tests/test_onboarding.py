"""First-run setup: name, what you do, goals, money; one page right after sign-up."""
import json
from datetime import date

import pytest
from sqlalchemy import func, select

from app.coach.agent import build_context
from app.models import Budget, Profile, User
from app.periods import today_for
from app.services import profile as profile_svc
from tests.helpers import sign_up

GOOD = {"display_name": "Asha", "occupation": "salaried", "goals": ["save_more", "emergency"],
        "background": "Software trainee in Pune, shares a flat", "monthly_income": "50,000",
        "fixed_costs": "20000", "savings_goal": "5000", "total_limit": "25000", "month_start_day": "1"}


def uid(db, email="a@example.com"):
    return db.scalars(select(User).where(User.email == email)).one().id


def prof(db, email="a@example.com"):
    return db.get(Profile, uid(db, email))


# ---------------- the flow
def test_signup_lands_on_the_welcome_page(client):
    r = client.post("/signup", data={"email": "a@example.com", "password": "correct-horse-1"}, follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/welcome"


def test_login_sends_people_who_have_not_finished_setup_to_welcome_and_others_home(client, db):
    sign_up(client)
    client.post("/logout")
    r = client.post("/login", data={"email": "a@example.com", "password": "correct-horse-1"}, follow_redirects=False)
    assert r.headers["location"] == "/welcome"
    client.post("/welcome", data=GOOD)
    client.post("/logout")
    r = client.post("/login", data={"email": "a@example.com", "password": "correct-horse-1"}, follow_redirects=False)
    assert r.headers["location"] == "/chat"
    assert client.get("/", follow_redirects=False).headers["location"] == "/chat"


def test_welcome_requires_login(client):
    assert client.get("/welcome", follow_redirects=False).status_code == 303
    assert client.post("/welcome", data=GOOD).status_code == 401
    assert client.post("/welcome/skip").status_code == 401


def test_the_page_offers_every_occupation_and_goal(client):
    sign_up(client)
    page = client.get("/welcome").text
    from app.onboarding import GOALS, OCCUPATIONS
    for _, label in OCCUPATIONS + GOALS:
        assert label in page
    assert "Skip for now" in page and "Finish setup" in page


# ---------------- saving
def test_finishing_setup_saves_profile_budget_and_marks_it_done(client, db):
    sign_up(client)
    r = client.post("/welcome", data=GOOD, follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/chat?welcome=1"
    p = prof(db)
    assert (p.display_name, p.occupation, p.onboarding_done) == ("Asha", "salaried", True)
    assert sorted(p.goals.split(",")) == ["emergency", "save_more"]
    assert (p.monthly_income_paise, p.fixed_costs_paise, p.savings_goal_paise) == (50000_00, 20000_00, 5000_00)
    assert p.background.startswith("Software trainee")
    b = db.scalars(select(Budget).where(Budget.user_id == uid(db))).one()
    assert b.total_limit_paise == 25000_00


def test_money_fields_are_optional(client, db):
    sign_up(client)
    r = client.post("/welcome", data={"display_name": "Ravi", "occupation": "student"}, follow_redirects=False)
    assert r.status_code == 303 and prof(db).onboarding_done is True
    assert db.scalar(select(func.count()).select_from(Budget)) == 0     # no limit given, no budget invented


def test_skip_marks_done_without_inventing_anything(client, db):
    sign_up(client)
    r = client.post("/welcome/skip", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/chat"
    p = prof(db)
    assert p.onboarding_done is True and p.monthly_income_paise == 0 and p.display_name is None
    assert db.scalar(select(func.count()).select_from(Budget)) == 0


def test_revisiting_prefills_the_saved_answers(client):
    sign_up(client)
    client.post("/welcome", data=GOOD)
    page = client.get("/welcome").text
    assert 'value="Asha"' in page and "Software trainee in Pune" in page and "50000" in page


@pytest.mark.parametrize("change,fragment", [
    ({"display_name": ""}, "what to call you"),
    ({"display_name": "x" * 150}, "too long"),
    ({"occupation": "wizard"}, "what you do"),
    ({"goals": ["save_more", "get_rich"]}, "goal"),
    ({"monthly_income": "-5"}, "negative"),
    ({"monthly_income": "lots"}, "amount"),
    ({"total_limit": "1e30"}, "amount"),
    ({"month_start_day": "40"}, "start day"),
    ({"background": "y" * 2000}, "too long"),
])
def test_bad_answers_are_refused_and_nothing_is_saved(client, db, change, fragment):
    sign_up(client)
    r = client.post("/welcome", data={**GOOD, **change})
    assert r.status_code == 400 and fragment in r.text.lower()
    assert db.get(Profile, uid(db)) is None
    assert db.scalar(select(func.count()).select_from(Budget)) == 0


def test_markup_in_the_name_is_escaped_everywhere(client):
    sign_up(client)
    client.post("/welcome", data={**GOOD, "display_name": "<img src=x onerror=alert(1)>"})
    for path in ("/welcome", "/budget", "/chat?welcome=1"):
        assert "<img src=x onerror" not in client.get(path).text, path


def test_one_user_cannot_touch_another_users_profile(client, db):
    sign_up(client, "a@example.com")
    client.post("/welcome", data=GOOD)
    from fastapi.testclient import TestClient
    other = TestClient(client.app)
    sign_up(other, "b@example.com")
    other.post("/welcome", data={**GOOD, "display_name": "Bela"})
    assert prof(db, "a@example.com").display_name == "Asha" and prof(db, "b@example.com").display_name == "Bela"


# ---------------- the coach actually uses it
def test_the_coach_context_carries_occupation_and_goals(client, db):
    sign_up(client)
    client.post("/welcome", data=GOOD)
    u = db.get(User, uid(db))
    person = build_context(db, u, today_for())["person"]
    assert person["occupation"] == "Salaried employee"
    assert person["goals"] == ["Save more each month", "Build an emergency fund"]


def test_context_for_someone_who_skipped_has_no_invented_details(client, db):
    sign_up(client)
    client.post("/welcome/skip")
    person = build_context(db, db.get(User, uid(db)), today_for())["person"]
    assert "occupation" not in person and "goals" not in person


def test_other_users_answers_never_reach_my_context(client, db):
    from fastapi.testclient import TestClient
    sign_up(client, "a@example.com")
    client.post("/welcome", data={**GOOD, "occupation": "student", "goals": ["pay_debt"]})
    other = TestClient(client.app)
    sign_up(other, "b@example.com")
    other.post("/welcome", data=GOOD)
    mine = build_context(db, db.get(User, uid(db, "a@example.com")), today_for())["person"]
    assert mine["occupation"] == "Student" and mine["goals"] == ["Pay off a loan or card"]


# ---------------- greeting and editing later
def test_chat_greets_by_name_after_setup(client):
    sign_up(client)
    r = client.post("/welcome", data=GOOD, follow_redirects=True)
    assert "Welcome, Asha" in r.text


def test_budget_page_edits_the_same_details(client, db):
    sign_up(client)
    client.post("/welcome", data=GOOD)
    page = client.get("/budget").text
    assert "Salaried employee" in page and "Build an emergency fund" in page
    client.post("/budget", data={"display_name": "Asha", "occupation": "freelancer", "goals": ["pay_debt"],
                                 "monthly_income": "60000", "total_limit": "30000", "month_start_day": "1"})
    assert prof(db).occupation == "freelancer" and prof(db).goals == "pay_debt" and prof(db).onboarding_done is True


def test_someone_who_skipped_is_pointed_back_to_the_guided_setup(client):
    sign_up(client)
    client.post("/welcome/skip")
    for path in ("/dashboard", "/chat"):
        page = client.get(path).text
        assert 'href="/welcome"' in page and "Finish your setup" in page, path


def test_setup_note_disappears_once_a_budget_exists(client):
    sign_up(client)
    client.post("/welcome", data=GOOD)
    for path in ("/dashboard", "/chat"):
        assert "Finish your setup" not in client.get(path).text, path
