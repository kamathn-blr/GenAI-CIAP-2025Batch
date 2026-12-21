from unittest.mock import MagicMock, patch

from fastapi import status

from app.services import coach_service
from app.services.coach_service import COACH_DISCLAIMER, sanitize_coach_text


def test_sanitize_keeps_short_bold():
    assert sanitize_coach_text("**Protein:** 27g") == "**Protein:** 27g"


def test_sanitize_converts_asterisk_bullet_to_unicode_bullet():
    assert sanitize_coach_text("* Greek yogurt: 140 kcal") == "• Greek yogurt: 140 kcal"
    assert sanitize_coach_text("- Oats: 150 kcal") == "• Oats: 150 kcal"


def test_sanitize_removes_stray_asterisks():
    assert sanitize_coach_text("Focus on healthy fats* and carbs.") == "Focus on healthy fats and carbs."


def test_sanitize_removes_heading_hashes():
    assert sanitize_coach_text("# Plan") == "Plan"
    assert sanitize_coach_text("### Step 1: Warm-up") == "Step 1: Warm-up"


def test_sanitize_preserves_disclaimer_exactly():
    text = f"# Summary\n* Squat 3x8\n\n{COACH_DISCLAIMER}"
    out = sanitize_coach_text(text)
    assert out.endswith(COACH_DISCLAIMER)
    assert "Summary" in out
    assert "• Squat 3x8" in out
    assert "#" not in out
    assert "*" not in out


def test_sanitize_keeps_only_first_two_bold_phrases():
    text = "**First note** keep protein high, **Second note** sleep 8 hours, and **Third note** stay hydrated."
    out = sanitize_coach_text(text)
    assert out == "**First note** keep protein high, **Second note** sleep 8 hours, and Third note stay hydrated."


def test_coach_reply_sanitizes_before_saving_and_returning(client, auth_headers_user_a, monkeypatch):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    conv = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a).json()

    raw_model_text = (
        "### Workout Plan\n"
        "**Safety Note:** Stop if your knee hurts.\n"
        "* Goblet squat: 3x10*\n"
        "- Romanian deadlift: 3x8\n"
        "**Target:** ~3000 kcal, **Extra Bold:** stay consistent, **Another:** stretch."
    )

    mock_client = MagicMock()
    mock_resp = MagicMock()
    mock_choice = MagicMock()
    mock_choice.message.content = raw_model_text
    mock_choice.finish_reason = "stop"
    mock_resp.choices = [mock_choice]
    mock_client.chat.completions.create.return_value = mock_resp

    with patch.object(coach_service, "get_client", return_value=mock_client):
        res = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "Give me a safe leg plan"},
            headers=auth_headers_user_a,
        )

    assert res.status_code == status.HTTP_200_OK
    saved_text = res.json()["assistant_message"]["content"]
    assert "Workout Plan" in saved_text
    assert "#" not in saved_text
    assert "• Goblet squat: 3x10" in saved_text
    assert "• Romanian deadlift: 3x8" in saved_text
    assert "**Safety Note:**" in saved_text
    assert "**Target:**" in saved_text
    assert "**Extra Bold:**" not in saved_text
    assert "Extra Bold:" in saved_text
    assert COACH_DISCLAIMER in saved_text
