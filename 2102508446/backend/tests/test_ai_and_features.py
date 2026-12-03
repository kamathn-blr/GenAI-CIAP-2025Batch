from unittest.mock import patch

def test_calendar_events(client, auth_headers):
    # Create task with deadline
    client.post("/api/tasks", headers=auth_headers, json={
        "title": "Study Math",
        "subject": "Mathematics",
        "deadline": "2026-12-05T10:00:00",
        "priority": "High"
    })
    res = client.get("/api/calendar/events", headers=auth_headers)
    assert res.status_code == 200
    events = res.get_json()["data"]
    assert len(events) >= 1
    assert any(e["title"] == "Study Math" for e in events)

def test_notifications_generation(client, auth_headers):
    # Creating overdue task should trigger in-app notification
    client.post("/api/tasks", headers=auth_headers, json={
        "title": "Old Task",
        "subject": "History",
        "deadline": "2026-01-01T00:00:00",
        "priority": "Critical"
    })
    res = client.get("/api/notifications", headers=auth_headers)
    assert res.status_code == 200
    data = res.get_json()["data"]
    assert "notifications" in data
    assert data["unread_count"] >= 1

    # Mark all read
    read_res = client.post("/api/notifications/read-all", headers=auth_headers)
    assert read_res.status_code == 200

    # Recheck
    res2 = client.get("/api/notifications", headers=auth_headers)
    assert res2.get_json()["data"]["unread_count"] == 0

def test_analytics_overview(client, auth_headers):
    res = client.get("/api/analytics/overview", headers=auth_headers)
    assert res.status_code == 200
    data = res.get_json()["data"]
    assert "metrics" in data
    assert "priority_distribution" in data
    assert "weekly_trends" in data

def test_settings_update(client, auth_headers):
    res = client.get("/api/settings", headers=auth_headers)
    assert res.status_code == 200
    assert res.get_json()["data"]["settings"]["theme"] == "light"

    update_res = client.put("/api/settings", headers=auth_headers, json={
        "theme": "dark",
        "default_study_hours": 4.5,
        "preferred_study_time": "Morning"
    })
    assert update_res.status_code == 200
    assert update_res.get_json()["data"]["settings"]["theme"] == "dark"
    assert update_res.get_json()["data"]["settings"]["default_study_hours"] == 4.5

def test_ai_task_extraction_mocked(client, auth_headers):
    mock_extracted = {
        "title": "DBMS Assignment",
        "subject": "DBMS",
        "description": "Complete 10 SQL questions",
        "deadline": "2026-11-30",
        "estimated_duration": 180,
        "priority": "High",
        "missing_info_clarification": None
    }
    with patch("app.ai.gemini_provider.GeminiProvider.extract_task", return_value=mock_extracted):
        res = client.post("/api/ai/extract-task", headers=auth_headers, json={
            "text": "I have to complete my DBMS assignment containing 10 SQL questions. It must be submitted by 30 November. It will take approximately 3 hours."
        })
        assert res.status_code == 200
        data = res.get_json()["data"]
        assert data["title"] == "DBMS Assignment"
        assert data["subject"] == "DBMS"
        assert data["estimated_duration"] == 180

def test_ai_priority_recommendation(client, auth_headers):
    res = client.post("/api/ai/recommend-priority", headers=auth_headers, json={
        "title": "Urgent Project Report",
        "subject": "Software Engineering",
        "deadline": "2026-11-27T10:00:00",
        "estimated_duration": 120,
        "priority": "Medium"
    })
    assert res.status_code == 200
    data = res.get_json()["data"]
    assert "recommended_priority" in data
    assert "reason" in data
    assert "suggested_next_action" in data

def test_ai_study_plan_generation(client, auth_headers):
    res = client.post("/api/study-plans/generate", headers=auth_headers, json={
        "available_hours": 3,
        "preferred_time": "Evening",
        "target_days": "Next 7 Days"
    })
    assert res.status_code == 201
    plan = res.get_json()["data"]
    assert plan["title"]
    assert len(plan["sessions"]) > 0

def test_ai_chat_grounded(client, auth_headers):
    res = client.post("/api/chat/message", headers=auth_headers, json={
        "message": "What should I work on today?"
    })
    assert res.status_code == 200
    data = res.get_json()["data"]
    assert "user_message" in data
    assert "assistant_message" in data
    assert len(data["assistant_message"]["content"]) > 0

def test_task_extraction_does_not_auto_save(client, auth_headers):
    # Verify extraction does NOT automatically write to database without confirmation
    mock_extracted = {
        "title": "Preview Task",
        "subject": "CS",
        "description": "Preview details",
        "deadline": None,
        "estimated_duration": 45,
        "priority": "Medium",
        "missing_info_clarification": None
    }
    tasks_before = len(client.get("/api/tasks", headers=auth_headers).get_json()["data"])
    with patch("app.ai.gemini_provider.GeminiProvider.extract_task", return_value=mock_extracted):
        res = client.post("/api/ai/extract-task", headers=auth_headers, json={
            "text": "Read CS paper"
        })
        assert res.status_code == 200

    tasks_after = len(client.get("/api/tasks", headers=auth_headers).get_json()["data"])
    # Database tasks count must remain unchanged until explicitly confirmed and posted
    assert tasks_before == tasks_after

def test_ai_chat_user_isolation(client, auth_headers, other_user_headers):
    # User 1 creates a private task
    client.post("/api/tasks", headers=auth_headers, json={
        "title": "Secret Project 99",
        "subject": "Confidential"
    })
    # User 2 chats with Aura - User 2's context must NOT contain User 1's secret task
    chat_res = client.post("/api/chat/message", headers=other_user_headers, json={
        "message": "What tasks do I have?"
    })
    assert chat_res.status_code == 200
    content = chat_res.get_json()["data"]["assistant_message"]["content"]
    assert "Secret Project 99" not in content
