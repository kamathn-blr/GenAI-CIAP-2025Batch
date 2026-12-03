from unittest.mock import MagicMock, patch

from fastapi import status

from app.services import coach_service
from app.services.coach_service import (
    apply_profile_updates,
    detect_missing_history_question,
    extract_profile_updates,
)


def _mock_groq(text: str):
    mock_client = MagicMock()
    mock_resp = MagicMock()
    mock_choice = MagicMock()
    mock_choice.message.content = text
    mock_choice.finish_reason = "stop"
    mock_resp.choices = [mock_choice]
    mock_client.chat.completions.create.return_value = mock_resp
    return mock_client


def test_detect_missing_history_question_states(db_session, test_user_a):
    test_user_a.injury_history = None
    test_user_a.strength_history = None
    test_user_a.training_experience = None
    db_session.commit()

    # Empty strength/experience asks once
    q1 = detect_missing_history_question(test_user_a, "How do I build strength?", history=[])
    assert q1 is not None
    assert q1["field"] == "strength_history"

    # Once asked in history, does not ask again
    asked_hist = [{"role": "assistant", "content": q1["question"]}]
    assert detect_missing_history_question(test_user_a, "How do I build strength?", history=asked_hist) is None

    # Once stored, does not ask again even on empty history
    test_user_a.strength_history = "Bench 80 kg, squat 110 kg"
    assert detect_missing_history_question(test_user_a, "How do I build strength?", history=[]) is None

    # Empty injury history asks once on injury mention
    q_inj = detect_missing_history_question(test_user_a, "My shoulder hurts when lifting", history=[])
    assert q_inj is not None
    assert q_inj["field"] == "injury_history"
    assert "see a qualified professional" in q_inj["question"]


def test_empty_profile_strength_asks_once_saves_via_me_and_does_not_repeat(
    client, auth_headers_user_a, test_user_a, db_session, monkeypatch
):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    test_user_a.strength_history = None
    test_user_a.training_experience = None
    db_session.commit()

    conv = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a).json()

    # 1. Empty profile asks once when asking about strength
    with patch.object(coach_service, "get_client") as mock_get:
        res1 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "How should I improve my strength?"},
            headers=auth_headers_user_a,
        )
        assert res1.status_code == status.HTTP_200_OK
        reply1 = res1.json()["assistant_message"]["content"]
        assert "strength numbers" in reply1.lower()
        assert "?" in reply1
        mock_get.assert_not_called()

    # 2. User replies with numbers and experience -> saved and returned by GET /api/v1/auth/me
    mock_client = _mock_groq("Great base at 90 kg bench and 120 kg squat; aim for steady progression.")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        res2 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "Bench 90 kg, squat 120 kg, 2 years lifting"},
            headers=auth_headers_user_a,
        )
    assert res2.status_code == status.HTTP_200_OK
    assert "90 kg bench" in res2.json()["assistant_message"]["content"]

    me = client.get("/api/v1/auth/me", headers=auth_headers_user_a).json()
    assert me["training_experience"] == "2 years"
    assert "bench 60 kg" in (me["strength_history"] or "").lower() or "bench 90 kg" in (me["strength_history"] or "").lower()
    assert me["injury_history"] is None

    # 3. Second strength question in a fresh conversation does NOT ask again
    conv2 = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a).json()
    mock_client2 = _mock_groq("Since you already bench 90 kg with 2 years lifting, add 2.5 kg weekly.")
    with patch.object(coach_service, "get_client", return_value=mock_client2):
        res3 = client.post(
            f"/api/v1/coach/conversations/{conv2['id']}/messages",
            json={"content": "How do I push my strength higher?"},
            headers=auth_headers_user_a,
        )
    assert res3.status_code == status.HTTP_200_OK
    reply3 = res3.json()["assistant_message"]["content"]
    assert "What are your current strength numbers" not in reply3
    assert "add 2.5 kg weekly" in reply3


def test_injury_routes_to_see_professional_without_workout_plan_and_saves_once(
    client, auth_headers_user_a, test_user_a, db_session, monkeypatch
):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    test_user_a.injury_history = None
    db_session.commit()

    conv = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a).json()

    # 1. Reporting an unspecified injury on empty profile -> asks once and refers to a professional without workout plan
    with patch.object(coach_service, "get_client") as mock_get:
        res1 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "I have an injury, give me a workout routine"},
            headers=auth_headers_user_a,
        )
        assert res1.status_code == status.HTTP_200_OK
        r1 = res1.json()["assistant_message"]["content"]
        assert "see a qualified professional" in r1.lower()
        assert "sets" not in r1.lower()
        assert "reps" not in r1.lower()
        mock_get.assert_not_called()

    # 2. User answers with specific injury -> saved to injury_history via GET /me, and routes to professional without workout plan even if LLM tried to prescribe sets/reps
    bad_llm = _mock_groq("Try Squat 3 sets x 10 reps today.")
    with patch.object(coach_service, "get_client", return_value=bad_llm):
        res2 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "My right knee hurts sharply when I bend it"},
            headers=auth_headers_user_a,
        )
    assert res2.status_code == status.HTTP_200_OK
    r2 = res2.json()["assistant_message"]["content"]
    assert "see a qualified professional" in r2.lower()
    assert "3 sets x 10 reps" not in r2

    me = client.get("/api/v1/auth/me", headers=auth_headers_user_a).json()
    assert "right knee hurts" in (me["injury_history"] or "").lower()

    # 3. Follow-up question after injury_history is saved does NOT ask for injury history again
    mock_ok = _mock_groq("Focus on upper body pulling and core stability while your knee heals.")
    with patch.object(coach_service, "get_client", return_value=mock_ok):
        res3 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "What upper body movements can I do?"},
            headers=auth_headers_user_a,
        )
    assert res3.status_code == status.HTTP_200_OK
    r3 = res3.json()["assistant_message"]["content"]
    assert "would you like me to save to your profile" not in r3.lower()
    assert "upper body pulling" in r3.lower()


def test_extract_profile_updates_unit_cases(db_session, test_user_a):
    # a. Strength statement sets training_experience & strength_history, leaves injury_history None
    test_user_a.training_experience = None
    test_user_a.strength_history = None
    test_user_a.injury_history = None
    db_session.commit()

    up_a = extract_profile_updates("I have been lifting for about 2 years and I bench 60 kg.")
    assert up_a["training_experience"] == "2 years"
    assert up_a["strength_history"] == "bench 60 kg"
    assert "injury_history" not in up_a
    apply_profile_updates(db_session, test_user_a, up_a)
    assert test_user_a.training_experience == "2 years"
    assert test_user_a.strength_history == "bench 60 kg"
    assert test_user_a.injury_history is None

    # b. Pain statement sets injury_history, leaves strength_history unchanged
    up_b = extract_profile_updates("My left knee hurts when I squat.")
    assert "injury_history" in up_b
    assert "left knee hurts when i squat" in up_b["injury_history"].lower()
    assert "strength_history" not in up_b
    apply_profile_updates(db_session, test_user_a, up_b)
    assert test_user_a.strength_history == "bench 60 kg"
    assert "left knee hurts" in (test_user_a.injury_history or "").lower()

    # c. Unrelated message changes no profile field
    up_c = extract_profile_updates("I went for a walk and had a salad.")
    assert up_c == {}

    # d. Coach reply containing '?' and 'strength' + neutral user message -> nothing saved
    up_d = extract_profile_updates(
        "Okay thanks!",
        last_assistant_msg="What is your current strength and lifting history?",
    )
    assert up_d == {}

    # e. Later unrelated message does NOT overwrite existing injury_history
    prev_inj = test_user_a.injury_history
    up_e = extract_profile_updates(
        "I went for a walk and had a salad.",
        last_assistant_msg="You listed an injury earlier, what did you eat today?",
    )
    apply_profile_updates(db_session, test_user_a, up_e)
    assert test_user_a.injury_history == prev_inj

    # f. Explicit "no injuries" sets injury_history to "none" cleanly
    up_f = extract_profile_updates("I have been lifting 2 years, bench 60 kg, no injuries.")
    assert up_f["training_experience"] == "2 years"
    assert up_f["strength_history"] == "bench 60 kg"
    assert up_f["injury_history"] == "none"


def test_new_account_workout_asks_three_history_items_and_no_plan(
    client, auth_headers_user_a, test_user_a, db_session, monkeypatch
):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    test_user_a.bodyweight_kg = None
    test_user_a.training_experience = None
    test_user_a.strength_history = None
    test_user_a.injury_history = None
    db_session.commit()

    conv = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a).json()
    with patch.object(coach_service, "get_client") as mock_get:
        res = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "What workout should I do this week?"},
            headers=auth_headers_user_a,
        )
    assert res.status_code == status.HTTP_200_OK
    reply = res.json()["assistant_message"]["content"]
    low = reply.lower()
    assert "training experience" in low
    assert "strength" in low or "lifts" in low
    assert "injur" in low or "pain" in low
    assert "sets" not in low
    assert "reps" not in low
    assert "day 1" not in low
    assert "bodyweight" not in low
    mock_get.assert_not_called()


def test_new_account_protein_asks_bodyweight_without_gram_number(
    client, auth_headers_user_a, test_user_a, db_session, monkeypatch
):
    import re

    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    test_user_a.bodyweight_kg = None
    test_user_a.training_experience = None
    test_user_a.strength_history = None
    test_user_a.injury_history = None
    db_session.commit()

    conv = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a).json()
    mock_client = _mock_groq("What is your current bodyweight in kg or lbs?")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        res = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "How much protein should I eat?"},
            headers=auth_headers_user_a,
        )
    assert res.status_code == status.HTTP_200_OK
    reply = res.json()["assistant_message"]["content"]
    assert "weight" in reply.lower()
    assert "?" in reply
    assert not re.search(r"\b\d+(?:\.\d+)?\s*(?:g|grams?)\b", reply, re.I)


def test_account_with_history_gets_workout_plan_without_repeating_questions(
    client, auth_headers_user_a, test_user_a, db_session, monkeypatch
):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    test_user_a.training_experience = "2 years"
    test_user_a.strength_history = "bench 60 kg"
    test_user_a.injury_history = "none"
    db_session.commit()

    conv = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a).json()
    plan_text = (
        "Day 1: Upper Body\n"
        "1. Bench Press: 3 sets x 8 reps\n"
        "Day 2: Lower Body\n"
        "1. Goblet Squat: 3 sets x 10 reps"
    )
    mock_client = _mock_groq(plan_text)
    with patch.object(coach_service, "get_client", return_value=mock_client):
        res = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "What workout should I do this week?"},
            headers=auth_headers_user_a,
        )
    assert res.status_code == status.HTTP_200_OK
    reply = res.json()["assistant_message"]["content"]
    assert "Day 1: Upper Body" in reply
    assert "Could you share a few details?" not in reply


def test_workout_history_not_repeated_when_already_asked_in_conversation(
    client, auth_headers_user_a, test_user_a, db_session, monkeypatch
):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    test_user_a.bodyweight_kg = None
    test_user_a.training_experience = None
    test_user_a.strength_history = None
    test_user_a.injury_history = None
    db_session.commit()

    conv = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a).json()

    # First ask triggers the 3-item history checklist
    with patch.object(coach_service, "get_client") as mock_get:
        res1 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "What workout should I do this week?"},
            headers=auth_headers_user_a,
        )
        assert res1.status_code == status.HTTP_200_OK
        mock_get.assert_not_called()

    # Second workout message in same conversation must NOT repeat the 3-item checklist
    mock_client = _mock_groq("Tell me whenever you are ready to share your background.")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        res2 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "What workout should I do this week?"},
            headers=auth_headers_user_a,
        )
    assert res2.status_code == status.HTTP_200_OK
    reply2 = res2.json()["assistant_message"]["content"]
    assert "Your training experience" not in reply2
    assert "whenever you are ready" in reply2
