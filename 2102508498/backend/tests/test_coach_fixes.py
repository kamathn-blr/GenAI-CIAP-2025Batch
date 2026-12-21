import re
from unittest.mock import MagicMock, patch

from app.services import coach_service
from app.services.coach_service import (
    COACH_DISCLAIMER,
    SYSTEM_PROMPT,
    build_context,
    coach_reply,
    sanitize_coach_text,
)


def _mock_groq(text: str, finish_reason: str = "stop"):
    mock_client = MagicMock()
    mock_resp = MagicMock()
    mock_choice = MagicMock()
    mock_choice.message.content = text
    mock_choice.finish_reason = finish_reason
    mock_resp.choices = [mock_choice]
    mock_client.chat.completions.create.return_value = mock_resp
    return mock_client


def test_saved_targets_used_instead_of_calculated_values(db_session, test_user_a, monkeypatch):
    test_user_a.age = 27
    test_user_a.sex = "male"
    test_user_a.height_cm = 180.0
    test_user_a.bodyweight_kg = 78.0
    test_user_a.activity_level = "moderate"
    test_user_a.goal = "gain"
    test_user_a.target_calories = 2800
    test_user_a.target_protein_g = 150.0
    test_user_a.target_carbs_g = 320.0
    test_user_a.target_fat_g = 80.0
    db_session.commit()

    ctx = build_context(db_session, test_user_a)
    assert "Targets (set by you):" in ctx
    assert "Daily Target: 2800 kcal (set by you)" in ctx
    assert "Protein: 150.0g (set by you)" in ctx
    assert "3051" not in ctx
    assert "140.4" not in ctx

    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")
    mock_client = _mock_groq("Using your saved profile targets, aim for 2800 kcal and 150g protein per day.")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        reply = coach_reply(db_session, test_user_a, "How much protein and calories should I eat?")

    sent_user_prompt = mock_client.chat.completions.create.call_args.kwargs["messages"][-1]["content"]
    assert "Targets (set by you):" in sent_user_prompt
    assert "2800 kcal" in sent_user_prompt
    assert "150.0g" in sent_user_prompt
    assert "2800 kcal" in (reply or "")
    assert "150g protein" in (reply or "")


def test_leg_split_has_multiple_day_headings(db_session, test_user_a, monkeypatch):
    test_user_a.training_experience = "2 years"
    test_user_a.strength_history = "squat 100 kg"
    test_user_a.injury_history = "mild right knee pain"
    db_session.commit()

    assert "2 to 3 training days" in SYSTEM_PROMPT
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    split_text = (
        "Here is a 2-day knee-friendly leg split.\n\n"
        "Day 1: Quad Focus\n"
        "1. High-Foot Leg Press: 3 x 12\n"
        "2. Leg Extensions: 3 x 15\n"
        "3. Calf Raises: 3 x 15\n"
        "4. Seated Abduction: 3 x 15\n\n"
        "Day 2: Hamstring & Glute Focus\n"
        "1. Romanian Deadlift: 3 x 10\n"
        "2. Seated Leg Curl: 3 x 12\n"
        "3. Hip Thrust: 3 x 10\n"
        "4. Standing Calf Raise: 3 x 15"
    )
    mock_client = _mock_groq(split_text)
    with patch.object(coach_service, "get_client", return_value=mock_client):
        reply = coach_reply(db_session, test_user_a, "Give me a leg workout split")

    assert reply is not None
    assert reply.count("Day ") >= 2


def test_over_limit_reply_ends_with_food_plan_prompt_and_complete_sentence(db_session, test_user_a, monkeypatch):
    test_user_a.training_experience = "2 years"
    test_user_a.strength_history = "squat 100 kg"
    test_user_a.injury_history = "none"
    db_session.commit()

    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    cutoff_text = (
        "Day 1 Workout: Leg Press 3x12 with higher foot placement.\n"
        "Day 2 Workout: Romanian Deadlift 3x10 with controlled tempo.\n"
        "For dinner you can also try grilling"
    )
    mock_client = _mock_groq(cutoff_text, finish_reason="length")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        reply = coach_reply(db_session, test_user_a, "Give me a leg workout and food plan")

    assert reply is not None
    body = reply.replace(f"\n\n{COACH_DISCLAIMER}", "").strip()
    assert "grilling" not in body
    assert body.endswith("Reply 'food plan' for the meal plan.")


def test_math_asterisk_preserved_as_times_while_stray_asterisks_removed():
    assert sanitize_coach_text("Formula: 78.0 / (1.80 * 1.80) = 24.0") == "Formula: 78.0 / (1.80 × 1.80) = 24.0"
    assert sanitize_coach_text("Volume: 3 * 2 = 6 and fats*") == "Volume: 3 × 2 = 6 and fats"


def test_disclaimer_appears_only_once_even_when_model_repeats_it(db_session, test_user_a, monkeypatch):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    model_with_dups = (
        "Your BMI is 24.0 based on 180 cm and 78 kg.\n\n"
        "General guidance and estimates, not medical advice. For injuries, symptoms, or medical conditions, see a qualified professional.\n\n"
        "This estimate is not medical advice."
    )
    mock_client = _mock_groq(model_with_dups)
    with patch.object(coach_service, "get_client", return_value=mock_client):
        reply = coach_reply(db_session, test_user_a, "What is my BMI?")

    assert reply is not None
    assert reply.count(COACH_DISCLAIMER) == 1
    assert reply.lower().count("not medical advice") == 1


def test_latex_removed_from_coach_replies():
    out1 = sanitize_coach_text("Height squared: $1.80 \\times 1.80 = 3.24$ m^2.")
    assert out1 == "Height squared: 1.80 × 1.80 = 3.24 m^2."
    assert "$" not in out1
    assert "\\" not in out1

    out2 = sanitize_coach_text("Formula: $\\text{BMI} = \\frac{78.0}{3.24} = 24.07$.")
    assert "$" not in out2
    assert "\\" not in out2
    assert "BMI = 78.0 / 3.24 = 24.07" in out2


def test_five_bold_phrases_keeps_only_two_and_max_one_safety_note():
    text = (
        "**Daily Target:** 2800 kcal. "
        "**Safety Note:** Stop if sharp pain occurs. "
        "**Medical Warning:** Consult a doctor if swollen. "
        "**Protein Goal:** 150g per day. "
        "**Next Step:** Log dinner tonight."
    )
    out = sanitize_coach_text(text)
    kept = re.findall(r"\*\*([^\n]+?)\*\*", out)
    assert len(kept) == 2
    assert kept == ["Daily Target:", "Safety Note:"]
    assert "Medical Warning: Consult a doctor if swollen." in out
    assert "Protein Goal: 150g per day." in out
    assert "Next Step: Log dinner tonight." in out


def test_new_user_without_bodyweight_asks_only_for_bodyweight_and_no_gram_number(client, monkeypatch):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "email": "nobodyweight@example.com",
            "password": "StrongPassword123!",
            "name": "No Weight User",
        },
    )
    assert reg_res.status_code == 201
    assert reg_res.json()["bodyweight_kg"] is None

    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "nobodyweight@example.com", "password": "StrongPassword123!"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}
    conv = client.post("/api/v1/coach/conversations", json={}, headers=headers).json()

    # Even if mocked LLM tries to assume 70kg and output a gram number, coach enforces bodyweight-only question
    mock_client = _mock_groq("Assuming 70 kg, eat 120g of protein per day.")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        res_b1 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "How much protein should I eat?"},
            headers=headers,
        )
    assert res_b1.status_code == 200
    b1_reply = res_b1.json()["assistant_message"]["content"]
    assert "weight" in b1_reply.lower()
    assert "?" in b1_reply
    assert not re.search(r"\b\d+(?:\.\d+)?\s*(?:g|grams?)\b", b1_reply, re.I)

    # Reply "78 kg" saves to profile and calculates with 78 kg
    mock_client2 = _mock_groq("At 78.0 kg, aim for 125g to 172g protein per day as an estimate.")
    with patch.object(coach_service, "get_client", return_value=mock_client2):
        res_b2 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "78 kg"},
            headers=headers,
        )
    assert res_b2.status_code == 200
    assert res_b2.json()["profile_updated"]["bodyweight_kg"] == 78.0
    sent_b2 = mock_client2.chat.completions.create.call_args.kwargs["messages"][-1]["content"]
    assert "Weight: 78.0 kg" in sent_b2
    me = client.get("/api/v1/auth/me", headers=headers).json()
    assert me["bodyweight_kg"] == 78.0


def test_estimated_targets_include_exact_estimated_token_next_to_each_number(db_session, test_user_a, monkeypatch):
    test_user_a.age = 28
    test_user_a.sex = "male"
    test_user_a.height_cm = 178.0
    test_user_a.bodyweight_kg = 76.0
    test_user_a.activity_level = "moderate"
    test_user_a.goal = "maintain"
    test_user_a.target_calories = 2500
    test_user_a.target_protein_g = None
    test_user_a.target_carbs_g = None
    test_user_a.target_fat_g = None
    db_session.commit()

    ctx = build_context(db_session, test_user_a, question="How much protein and calories should I eat?")
    assert "2693 kcal (estimated)" in ctx
    assert "136.8g (estimated)" in ctx

    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")
    mock_client = _mock_groq("Aim for 2,693 kcal and 137 g protein per day (1.8 g per kg).")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        reply = coach_service.coach_reply(
            db_session, test_user_a, "How much protein and calories should I eat?"
        )
    assert reply is not None
    assert "2,693 kcal (estimated)" in reply
    assert "137 g protein (estimated)" in reply
    assert "1.8 g per kg (estimated)" not in reply

    # (c) Saved 2555 kcal and 165 g -> no "(estimated)" label
    test_user_a.target_calories = 2555
    test_user_a.custom_calories_set = True
    test_user_a.target_protein_g = 165.0
    db_session.commit()
    mock_saved = _mock_groq("Your saved targets are 2,555 kcal and 165 g protein.")
    with patch.object(coach_service, "get_client", return_value=mock_saved):
        saved_reply = coach_service.coach_reply(
            db_session, test_user_a, "How much protein and calories should I eat?"
        )
    assert saved_reply is not None
    assert "2,555 kcal (estimated)" not in saved_reply
    assert "165 g protein (estimated)" not in saved_reply


def test_saved_2500_kcal_via_me_never_labeled_estimated_while_unsaved_is(client, monkeypatch):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "flagcheck@example.com",
            "password": "StrongPassword123!",
            "name": "Flag Check",
            "age": 28,
            "sex": "male",
            "height_cm": 178.0,
            "bodyweight_kg": 76.0,
            "activity_level": "moderate",
            "goal": "maintain",
        },
    )
    assert reg.status_code == 201
    tok = client.post(
        "/api/v1/auth/login",
        json={"email": "flagcheck@example.com", "password": "StrongPassword123!"},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {tok}"}
    conv = client.post("/api/v1/coach/conversations", json={}, headers=headers).json()

    # (b) No saved target yet -> each estimated number carries "(estimated)"
    mock_unsaved = _mock_groq("Your target is 2,693 kcal and 137 g protein per day.")
    with patch.object(coach_service, "get_client", return_value=mock_unsaved):
        r_unsaved = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "What are my daily calorie and protein targets?"},
            headers=headers,
        )
    assert r_unsaved.status_code == 200
    body_unsaved = r_unsaved.json()["assistant_message"]["content"]
    assert "2,693 kcal (estimated)" in body_unsaved
    assert "137 g protein (estimated)" in body_unsaved

    # (a) Explicitly save target_calories = 2500 via PATCH /me -> no "(estimated)" label on 2500
    p_res = client.patch("/api/v1/auth/me", json={"target_calories": 2500}, headers=headers)
    assert p_res.status_code == 200

    mock_2500 = _mock_groq("Your saved calorie target is 2,500 kcal per day.")
    with patch.object(coach_service, "get_client", return_value=mock_2500):
        r_2500 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "What is my daily calorie target?"},
            headers=headers,
        )
    assert r_2500.status_code == 200
    body_2500 = r_2500.json()["assistant_message"]["content"]
    sent_2500 = mock_2500.chat.completions.create.call_args.kwargs["messages"][-1]["content"]
    assert "Targets (set by you): Daily Target: 2500 kcal (set by you)" in sent_2500
    assert "(estimated)" not in body_2500
