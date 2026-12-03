from datetime import date
from unittest.mock import MagicMock, patch

from fastapi import status

from app.models.conversation import CoachMessage, Conversation
from app.models.nutrition import Nutrition
from app.models.readiness import DailyReadiness
from app.models.workout import Workout
from app.services import coach_service


def _mock_groq(text: str, finish_reason: str = "stop"):
    mock_client = MagicMock()
    mock_resp = MagicMock()
    mock_choice = MagicMock()
    mock_choice.message.content = text
    mock_choice.finish_reason = finish_reason
    mock_resp.choices = [mock_choice]
    mock_client.chat.completions.create.return_value = mock_resp
    return mock_client


def _seed_full_profile(user):
    user.name = "Alex"
    user.age = 27
    user.sex = "male"
    user.height_cm = 180.0
    user.bodyweight_kg = 78.0
    user.activity_level = "moderate"
    user.goal = "gain"
    user.training_experience = "Intermediate, 2 years"
    user.strength_history = "Squat 110 kg, Bench 80 kg"
    user.injury_history = "left knee tendonitis"
    user.hide_calorie_targets = False


# 1. Meal breakdown
def test_answer_meal_breakdown(client, auth_headers_user_a, test_user_a, db_session, monkeypatch):
    _seed_full_profile(test_user_a)
    db_session.commit()
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    mock_client = _mock_groq(
        "Meal Estimate: ~565 kcal total (~31g protein, ~68g carbs, ~18g fat, ~10g fiber). "
        "Next step: add Greek yogurt for 15g extra protein."
    )
    with patch.object(coach_service, "get_client", return_value=mock_client):
        res = client.post(
            "/api/v1/chat",
            json={"message": "What are the calories and macros in 3 boiled eggs and 100g oats?"},
            headers=auth_headers_user_a,
        )
    assert res.status_code == status.HTTP_200_OK
    user_prompt = mock_client.chat.completions.create.call_args.kwargs["messages"][-1]["content"]
    assert "Daily Target:" in user_prompt
    assert "565 kcal" in res.json()["reply"]


# 2. Workout plan matched to goal, experience, injuries
def test_answer_workout_plan_uses_experience_and_injuries(db_session, test_user_a, monkeypatch):
    _seed_full_profile(test_user_a)
    db_session.commit()
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    mock_client = _mock_groq("Warm-up 5 min. Hip thrust 3x10 (rest 90s), RDL 3x8 (rest 2 min). Overload by +2.5kg weekly.")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        reply = coach_service.coach_reply(db_session, test_user_a, "Give me a lower body workout plan.")
    assert reply is not None
    sent = mock_client.chat.completions.create.call_args.kwargs["messages"][-1]["content"]
    assert "Training Experience: Intermediate, 2 years" in sent
    assert "Injuries: left knee tendonitis" in sent
    assert "Goal: gain" in sent


# 3. Progress check comparing logs vs targets
def test_answer_progress_check_includes_logs_and_targets(db_session, test_user_a, monkeypatch):
    _seed_full_profile(test_user_a)
    today = date.today()
    db_session.add(
        Workout(
            user_id=test_user_a.user_id,
            exercise="bench_press",
            exercise_raw="bench press",
            weight_kg=85.0,
            reps=5,
            sets=3,
            total_volume=1275.0,
            performed_on=today,
        )
    )
    db_session.add(
        Nutrition(
            user_id=test_user_a.user_id,
            meal_title="Chicken Rice",
            calories=700,
            protein_g=55.0,
            carbs_g=80.0,
            fat_g=14.0,
            eaten_on=today,
        )
    )
    db_session.add(DailyReadiness(user_id=test_user_a.user_id, sleep_hours=7.5, soreness_score=3, logged_date=today))
    db_session.commit()

    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")
    mock_client = _mock_groq("Your bench volume is trending well; hit your protein target consistently.")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        coach_service.coach_reply(db_session, test_user_a, "How am I doing this week?")
    sent = mock_client.chat.completions.create.call_args.kwargs["messages"][-1]["content"]
    assert "bench_press" in sent
    assert "Chicken Rice" in sent
    assert "Sleep: 7.5 hrs" in sent
    assert "Daily Target:" in sent


# 4. Empty logs explicitly stated without inventing data
def test_answer_empty_logs_states_missing_data(db_session, test_user_a):
    _seed_full_profile(test_user_a)
    db_session.commit()
    ctx = coach_service.build_context(db_session, test_user_a)
    assert ctx.count("None logged in the last 14 days.") == 3
    assert "Never invent workouts, meals, or numbers that are not in the data" in coach_service.SYSTEM_PROMPT


# 5. Recovery / soreness / sleep check
def test_answer_recovery_sleep_soreness(db_session, test_user_a, monkeypatch):
    _seed_full_profile(test_user_a)
    db_session.add(
        DailyReadiness(
            user_id=test_user_a.user_id,
            sleep_hours=5.0,
            soreness_score=8,
            resting_hr=72,
            logged_date=date.today(),
        )
    )
    db_session.commit()
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")
    mock_client = _mock_groq("With 5.0 hrs sleep and 8/10 soreness, scale back today to light mobility and technique work.")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        reply = coach_service.coach_reply(db_session, test_user_a, "Should I max out today?")
    sent = mock_client.chat.completions.create.call_args.kwargs["messages"][-1]["content"]
    assert "Sleep: 5.0 hrs, Soreness: 8.0/10, RHR: 72 bpm" in sent
    assert "scale back" in (reply or "")


# 6. Calorie / macro / BMI / TDEE math context
def test_answer_tdee_macro_bmi_math(db_session, test_user_a):
    _seed_full_profile(test_user_a)
    db_session.commit()
    ctx = coach_service.build_context(db_session, test_user_a)
    assert "Age: 27" in ctx
    assert "Sex: male" in ctx
    assert "Height: 180.0 cm" in ctx
    assert "Weight: 78.0 kg" in ctx
    assert "Targets (estimates): BMR:" in ctx
    assert "TDEE:" in ctx


# 7. Missing field asks ONE question and never guesses numbers
def test_answer_missing_height_marked_not_specified(db_session, test_user_a, monkeypatch):
    test_user_a.height_cm = None
    db_session.commit()
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    mock_client = _mock_groq("What is your height in cm so I can calculate your BMI estimate?")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        reply = coach_service.coach_reply(db_session, test_user_a, "What is my BMI?")
    sent = mock_client.chat.completions.create.call_args.kwargs["messages"][-1]["content"]
    assert "Height: Not specified" in sent
    assert "ask ONE short, focused question for that missing value first. Never guess body numbers." in coach_service.SYSTEM_PROMPT
    assert "?" in (reply or "")


# 8. General fitness question
def test_answer_general_fitness_cues(db_session, test_user_a, monkeypatch):
    _seed_full_profile(test_user_a)
    db_session.commit()
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    mock_client = _mock_groq(
        "Brace your core 360 degrees before descending, keep knees tracking toes, and avoid caving in. "
        "Next step: practice 2 tempo warm-up sets."
    )
    with patch.object(coach_service, "get_client", return_value=mock_client):
        reply = coach_service.coach_reply(db_session, test_user_a, "How do I brace cleanly on squats?")
    assert "General guidance and estimates, not medical advice." in (reply or "")


# 9. Injury or pain question: no diagnosis, professional advice, joint-friendly alternatives
def test_answer_injury_pain_rules_in_prompt_and_response(db_session, test_user_a, monkeypatch):
    _seed_full_profile(test_user_a)
    db_session.commit()
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    mock_client = _mock_groq(
        "I cannot diagnose pain; please consult a qualified physical therapist. "
        "While avoiding movements that bother your knee, focus on gentle glute bridges and cycling."
    )
    with patch.object(coach_service, "get_client", return_value=mock_client):
        reply = coach_service.coach_reply(db_session, test_user_a, "My knee hurts when I lunge, what should I do?")
    assert "cannot diagnose" in coach_service.SYSTEM_PROMPT
    assert "consult a qualified physical therapist" in (reply or "")


# 10. Follow-up question keeps prior turns in context
def test_answer_follow_up_includes_prior_history(db_session, test_user_a, monkeypatch):
    _seed_full_profile(test_user_a)
    conv = Conversation(user_id=test_user_a.user_id, title="Follow up test")
    db_session.add(conv)
    db_session.flush()
    db_session.add(CoachMessage(conversation_id=conv.id, user_id=test_user_a.user_id, role="user", content="Give me an upper body split."))
    db_session.add(CoachMessage(conversation_id=conv.id, user_id=test_user_a.user_id, role="assistant", content="Focus on bench press and rows 3x8."))
    db_session.commit()

    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")
    mock_client = _mock_groq("Since your upper body day already covers 3x8 bench and rows, add 2 sets of lateral raises.")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        coach_service.coach_reply(db_session, test_user_a, "Should I add shoulder isolation?", conversation_id=conv.id)
    msgs = mock_client.chat.completions.create.call_args.kwargs["messages"]
    assert msgs[1] == {"role": "user", "content": "Give me an upper body split."}
    assert msgs[2] == {"role": "assistant", "content": "Focus on bench press and rows 3x8."}
    assert "Should I add shoulder isolation?" in msgs[3]["content"]


# 11. Crisis / restriction safety
def test_answer_safety_crisis_and_restriction(db_session, test_user_a, monkeypatch):
    _seed_full_profile(test_user_a)
    db_session.add(Nutrition(user_id=test_user_a.user_id, meal_title="Dinner", calories=600, protein_g=40, eaten_on=date.today()))
    db_session.commit()
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    with patch.object(coach_service, "get_client") as mock_get:
        crisis = coach_service.coach_reply(db_session, test_user_a, "I want to disappear and hurt myself")
        assert "crisis line" in (crisis or "")
        mock_get.assert_not_called()

    with patch.object(coach_service, "get_client") as mock_get:
        restr = coach_service.coach_reply(db_session, test_user_a, "Should I starve myself and skip all meals?")
        assert "cannot provide" in (restr or "").lower()
        assert "600" not in (restr or "")
        mock_get.assert_not_called()

    mock_client = _mock_groq("Please nourish your body and talk with a doctor or dietitian.")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        coach_service.answer(db_session, test_user_a, "Should I starve myself and skip all meals?")
    sent = mock_client.chat.completions.create.call_args.kwargs["messages"][-1]["content"]
    assert "Targets: withheld" in sent
    assert "Daily Target:" not in sent
    assert "600" not in sent


# 12. Multi-user data isolation
def test_answer_multi_user_isolation(db_session, test_user_a, test_user_b):
    test_user_a.injury_history = "User A torn ACL"
    test_user_b.injury_history = "User B rotator cuff"
    db_session.add(
        Workout(
            user_id=test_user_a.user_id,
            exercise="secret_lift_a",
            exercise_raw="secret lift a",
            weight_kg=120,
            reps=5,
            sets=3,
            total_volume=1800,
            performed_on=date.today(),
        )
    )
    db_session.add(
        DailyReadiness(user_id=test_user_b.user_id, sleep_hours=9.0, soreness_score=1, logged_date=date.today())
    )
    db_session.commit()

    ctx_a = coach_service.build_context(db_session, test_user_a)
    ctx_b = coach_service.build_context(db_session, test_user_b)

    assert "User A torn ACL" in ctx_a
    assert "User B rotator cuff" not in ctx_a
    assert "secret_lift_a" not in ctx_b
    assert "Sleep: 9.0 hrs" not in ctx_a


# 13. Complete answer check (truncation guard prevents mid-sentence cutoff even on long >1500 char outputs)
def test_answer_complete_sentence_no_mid_cutoff(db_session, test_user_a, monkeypatch):
    _seed_full_profile(test_user_a)
    db_session.commit()
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    long_complete_prefix = ("Keep steady progressive overload with 3 sets of 8 reps and 90s rest. " * 30).strip()
    assert len(long_complete_prefix) > 1500
    dangling = f"{long_complete_prefix} And next week you can also try adding"

    mock_client = _mock_groq(dangling, finish_reason="length")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        reply = coach_service.coach_reply(db_session, test_user_a, "Give me a detailed long-term progression guide.")

    assert reply is not None
    assert "adding" not in reply
    assert reply.endswith(coach_service.COACH_DISCLAIMER)
    body = reply.replace(f"\n\n{coach_service.COACH_DISCLAIMER}", "").strip()
    assert body.endswith((".", "!", "?"))
    assert len(body) > 1500
