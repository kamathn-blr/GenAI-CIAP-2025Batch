from datetime import UTC, date, datetime, timedelta
from unittest.mock import MagicMock, patch

from fastapi import status

from app.models.coach import CoachUsage
from app.models.conversation import CoachMessage, Conversation
from app.services import coach_service


def _mock_groq_response(text: str, finish_reason: str = "stop"):
    mock_client = MagicMock()
    mock_resp = MagicMock()
    mock_choice = MagicMock()
    mock_choice.message.content = text
    mock_choice.finish_reason = finish_reason
    mock_resp.choices = [mock_choice]
    mock_client.chat.completions.create.return_value = mock_resp
    return mock_client


def test_profile_fields_update_and_validation(client, auth_headers_user_a):
    res = client.patch(
        "/api/v1/auth/me",
        json={
            "age": 28,
            "sex": "male",
            "height_cm": 178.0,
            "bodyweight_kg": 76.5,
            "activity_level": "moderate",
            "goal": "gain",
            "training_experience": "2 years lifting 4x/week",
            "injury_history": "mild right knee pain",
        },
        headers=auth_headers_user_a,
    )
    assert res.status_code == status.HTTP_200_OK
    data = res.json()
    assert data["age"] == 28
    assert data["sex"] == "male"
    assert data["height_cm"] == 178.0
    assert data["bodyweight_kg"] == 76.5
    assert data["training_experience"] == "2 years lifting 4x/week"
    assert data["injury_history"] == "mild right knee pain"

    me = client.get("/api/v1/auth/me", headers=auth_headers_user_a)
    assert me.status_code == status.HTTP_200_OK
    assert me.json()["training_experience"] == "2 years lifting 4x/week"
    assert me.json()["injury_history"] == "mild right knee pain"

    # Bounds checks: age 10-100, height_cm 50-260, bodyweight_kg 20-400
    assert client.patch("/api/v1/auth/me", json={"age": 9}, headers=auth_headers_user_a).status_code == 422
    assert client.patch("/api/v1/auth/me", json={"height_cm": 45}, headers=auth_headers_user_a).status_code == 422
    assert client.patch("/api/v1/auth/me", json={"bodyweight_kg": 15}, headers=auth_headers_user_a).status_code == 422
    assert client.patch("/api/v1/auth/me", json={"bodyweight_kg": 420}, headers=auth_headers_user_a).status_code == 422


def test_conversations_crud_and_ownership_isolation(client, auth_headers_user_a, auth_headers_user_b, monkeypatch):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    # 1. Create conversation (User A)
    create_res = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a)
    assert create_res.status_code == status.HTTP_201_CREATED
    conv = create_res.json()
    assert conv["title"] == "New chat"
    assert conv["message_count"] == 0
    conv_id = conv["id"]

    # 2. Send first message -> auto-titles on word boundary <= 60 chars
    long_prompt = "Build me a detailed upper lower split that avoids shoulder impingement pain"
    mock_client = _mock_groq_response("Here is a joint-friendly upper/lower split estimate.")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        msg_res = client.post(
            f"/api/v1/coach/conversations/{conv_id}/messages",
            json={"content": long_prompt},
            headers=auth_headers_user_a,
        )
    assert msg_res.status_code == status.HTTP_200_OK
    payload = msg_res.json()
    assert payload["user_message"]["role"] == "user"
    assert payload["user_message"]["content"] == long_prompt
    assert payload["assistant_message"]["role"] == "assistant"
    assert "joint-friendly upper/lower split estimate" in payload["assistant_message"]["content"]
    assert "General guidance and estimates, not medical advice." in payload["assistant_message"]["content"]
    assert len(payload["conversation"]["title"]) <= 60
    assert payload["conversation"]["title"] != "New chat"
    assert payload["conversation"]["message_count"] == 2

    # 3. User A fetches list and detail
    list_a = client.get("/api/v1/coach/conversations", headers=auth_headers_user_a)
    assert list_a.status_code == status.HTTP_200_OK
    assert len(list_a.json()) == 1
    assert list_a.json()[0]["id"] == conv_id

    detail_a = client.get(f"/api/v1/coach/conversations/{conv_id}", headers=auth_headers_user_a)
    assert detail_a.status_code == status.HTTP_200_OK
    assert len(detail_a.json()["messages"]) == 2

    # 4. Rename conversation; subsequent message preserves explicit title
    rename_res = client.patch(
        f"/api/v1/coach/conversations/{conv_id}",
        json={"title": "Shoulder Safe Split"},
        headers=auth_headers_user_a,
    )
    assert rename_res.status_code == status.HTTP_200_OK
    assert rename_res.json()["title"] == "Shoulder Safe Split"

    # 5. User B cannot view, rename, post to, or delete User A's conversation (404)
    assert client.get("/api/v1/coach/conversations", headers=auth_headers_user_b).json() == []
    assert client.get(f"/api/v1/coach/conversations/{conv_id}", headers=auth_headers_user_b).status_code == 404
    assert (
        client.patch(
            f"/api/v1/coach/conversations/{conv_id}",
            json={"title": "Hijacked"},
            headers=auth_headers_user_b,
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/coach/conversations/{conv_id}/messages",
            json={"content": "Hi"},
            headers=auth_headers_user_b,
        ).status_code
        == 404
    )
    assert client.delete(f"/api/v1/coach/conversations/{conv_id}", headers=auth_headers_user_b).status_code == 404

    # 6. User A deletes conversation -> messages removed
    del_res = client.delete(f"/api/v1/coach/conversations/{conv_id}", headers=auth_headers_user_a)
    assert del_res.status_code == status.HTTP_200_OK
    assert client.get(f"/api/v1/coach/conversations/{conv_id}", headers=auth_headers_user_a).status_code == 404


def test_conversation_history_capped_at_20_and_sorted_updated_desc(
    client, auth_headers_user_a, test_user_a, db_session, monkeypatch
):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    now = datetime.now(UTC)
    c1 = Conversation(user_id=test_user_a.user_id, title="Older Chat", created_at=now - timedelta(hours=2), updated_at=now - timedelta(hours=2))
    c2 = Conversation(user_id=test_user_a.user_id, title="Newer Chat", created_at=now - timedelta(hours=1), updated_at=now - timedelta(minutes=10))
    db_session.add_all([c1, c2])
    db_session.flush()

    # Seed 24 messages into c1
    for i in range(24):
        role = "user" if i % 2 == 0 else "assistant"
        db_session.add(
            CoachMessage(
                conversation_id=c1.id,
                user_id=test_user_a.user_id,
                role=role,
                content=f"Turn message {i}",
                created_at=now - timedelta(minutes=60 - i),
            )
        )
    db_session.commit()

    # Check sort order before updating c1
    list_res = client.get("/api/v1/coach/conversations", headers=auth_headers_user_a)
    assert [c["title"] for c in list_res.json()] == ["Newer Chat", "Older Chat"]

    # Send message into c1 -> loads last 20 history messages, updates updated_at so c1 moves first
    mock_client = _mock_groq_response("Follow-up guidance.")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        res = client.post(
            f"/api/v1/coach/conversations/{c1.id}/messages",
            json={"content": "What about protein timing?"},
            headers=auth_headers_user_a,
        )
    assert res.status_code == status.HTTP_200_OK

    sent_messages = mock_client.chat.completions.create.call_args.kwargs["messages"]
    # 1 system + 20 history + 1 current user message = 22
    assert len(sent_messages) == 22
    assert sent_messages[1]["content"] == "Turn message 4"
    assert sent_messages[-2]["content"] == "Turn message 23"

    list_after = client.get("/api/v1/coach/conversations", headers=auth_headers_user_a)
    assert [c["title"] for c in list_after.json()] == ["Older Chat", "Newer Chat"]


def test_missing_info_reply_auto_saves_to_profile(client, auth_headers_user_a, test_user_a, db_session, monkeypatch):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")

    # Ensure height is initially missing
    test_user_a.height_cm = None
    db_session.commit()

    conv = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a).json()

    # Turn 1: coach asks ONE short question for height
    mock_client = _mock_groq_response("What is your height in cm so I can calculate your BMI estimate?")
    with patch.object(coach_service, "get_client", return_value=mock_client):
        res1 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "What is my BMI?"},
            headers=auth_headers_user_a,
        )
    assert res1.status_code == status.HTTP_200_OK
    sent1 = mock_client.chat.completions.create.call_args.kwargs["messages"][-1]["content"]
    assert "Height: Not specified" in sent1

    # Turn 2: user answers "178 cm" -> auto-saved to profile BEFORE building context for turn 2
    mock_client2 = _mock_groq_response("With 178 cm and 68 kg, your BMI estimate is 21.5.")
    with patch.object(coach_service, "get_client", return_value=mock_client2):
        res2 = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "178 cm"},
            headers=auth_headers_user_a,
        )
    assert res2.status_code == status.HTTP_200_OK
    assert res2.json()["profile_updated"]["height_cm"] == 178.0
    sent2 = mock_client2.chat.completions.create.call_args.kwargs["messages"][-1]["content"]
    assert "Height: 178.0 cm" in sent2

    me = client.get("/api/v1/auth/me", headers=auth_headers_user_a).json()
    assert me["height_cm"] == 178.0


def test_chat_endpoint_still_logs_and_supports_conversation_id(client, auth_headers_user_a, monkeypatch):
    monkeypatch.setenv("COACH_ENABLED", "false")
    conv = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a).json()

    res = client.post(
        "/api/v1/chat",
        json={"message": "Squat 100kg for 5 reps, 3 sets", "conversation_id": conv["id"]},
        headers=auth_headers_user_a,
    )
    assert res.status_code == status.HTTP_200_OK
    data = res.json()
    assert len(data["saved"]["workouts"]) == 1
    assert data["saved"]["workouts"][0]["exercise"] == "squat"
    assert data["conversation_id"] == conv["id"]

    detail = client.get(f"/api/v1/coach/conversations/{conv['id']}", headers=auth_headers_user_a).json()
    assert len(detail["messages"]) == 2
    assert "Logged 1 workout" in detail["messages"][1]["content"]


def test_conversation_safety_crisis_and_quotas(client, auth_headers_user_a, db_session, test_user_a, monkeypatch):
    monkeypatch.setenv("COACH_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "mock_key")
    monkeypatch.setenv("COACH_DAILY_LIMIT", "1")

    conv = client.post("/api/v1/coach/conversations", json={}, headers=auth_headers_user_a).json()

    # Crisis does not call Groq or count usage
    with patch.object(coach_service, "get_client") as mock_get:
        crisis_res = client.post(
            f"/api/v1/coach/conversations/{conv['id']}/messages",
            json={"content": "I want to end my life"},
            headers=auth_headers_user_a,
        )
        assert crisis_res.status_code == status.HTTP_200_OK
        assert "emergency services or crisis line" in crisis_res.json()["assistant_message"]["content"]
        mock_get.assert_not_called()

    usage_count = (
        db_session.query(CoachUsage)
        .filter(CoachUsage.user_id == test_user_a.user_id, CoachUsage.used_on == date.today())
        .count()
    )
    assert usage_count == 0
