from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch


def register_user(client, name: str, email: str, password: str = "StrongPass123!"):
    resp = client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": password,
            "confirm_password": password,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def auth_header(token: str):
    return {"Authorization": f"Bearer {token}"}


def test_health_endpoint(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_auth_register_login_and_duplicate_prevention(client):
    reg = register_user(client, "Aarav Sharma", "aarav@example.com")
    assert reg["user"]["email"] == "aarav@example.com"
    assert "access_token" in reg

    dup = client.post(
        "/api/auth/register",
        json={
            "full_name": "Aarav Duplicate",
            "email": "aarav@example.com",
            "password": "StrongPass123!",
            "confirm_password": "StrongPass123!",
        },
    )
    assert dup.status_code == 409

    bad_login = client.post(
        "/api/auth/login",
        json={"email": "aarav@example.com", "password": "WrongPassword!"},
    )
    assert bad_login.status_code == 401

    good_login = client.post(
        "/api/auth/login",
        json={"email": "aarav@example.com", "password": "StrongPass123!"},
    )
    assert good_login.status_code == 200
    token = good_login.json()["access_token"]

    unauth = client.get("/api/auth/me")
    assert unauth.status_code == 401

    me = client.get("/api/auth/me", headers=auth_header(token))
    assert me.status_code == 200
    assert me.json()["full_name"] == "Aarav Sharma"


def test_team_project_task_permissions_and_workflow(client):
    leader = register_user(client, "Rahul Leader", "rahul@example.com")
    member = register_user(client, "Priya Member", "priya@example.com")
    outsider = register_user(client, "Eve Outsider", "eve@example.com")

    leader_hdr = auth_header(leader["access_token"])
    member_hdr = auth_header(member["access_token"])
    outsider_hdr = auth_header(outsider["access_token"])

    # Create Team
    team_resp = client.post(
        "/api/teams",
        json={"name": "AI Capstone Squad", "description": "Final year GenAI project"},
        headers=leader_hdr,
    )
    assert team_resp.status_code == 201
    team = team_resp.json()
    assert team["my_role"] == "Team Leader"

    # Invite Priya as Team Member
    invite_resp = client.post(
        f"/api/teams/{team['id']}/invite",
        json={"email": "priya@example.com", "role": "Team Member", "expires_in_hours": 48},
        headers=leader_hdr,
    )
    assert invite_resp.status_code == 201
    invite_token = invite_resp.json()["token"]

    # Priya joins via token
    join_resp = client.post("/api/teams/join", json={"token": invite_token}, headers=member_hdr)
    assert join_resp.status_code == 200
    assert join_resp.json()["member_count"] == 2

    # Team Member cannot create project
    forbidden_proj = client.post(
        "/api/projects",
        json={"name": "Unauthorized Project", "team_id": team["id"]},
        headers=member_hdr,
    )
    assert forbidden_proj.status_code == 403

    # Team Leader creates project
    deadline = (datetime.now(timezone.utc) + timedelta(days=14)).isoformat()
    proj_resp = client.post(
        "/api/projects",
        json={
            "name": "Hospital Management System",
            "description": "Full-stack clinical scheduler",
            "category": "Healthcare SaaS",
            "team_id": team["id"],
            "priority": "High",
            "status": "Active",
            "deadline": deadline,
        },
        headers=leader_hdr,
    )
    assert proj_resp.status_code == 201
    project = proj_resp.json()

    # Outsider cannot view project
    assert client.get(f"/api/projects/{project['id']}", headers=outsider_hdr).status_code == 403

    # Leader creates and assigns task to Priya
    task_resp = client.post(
        "/api/tasks",
        json={
            "project_id": project["id"],
            "title": "Design PostgreSQL Schema",
            "description": "Create normalized tables and Alembic migration",
            "assigned_to": member["user"]["id"],
            "priority": "High",
            "estimated_effort_hours": 6.0,
            "deadline": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(),
        },
        headers=leader_hdr,
    )
    assert task_resp.status_code == 201
    task = task_resp.json()
    assert task["assigned_to"] == member["user"]["id"]

    # Priya receives notification
    notifs = client.get("/api/notifications", headers=member_hdr).json()
    assert any(n["type"] == "task_assigned" for n in notifs)

    # Team Member cannot reassign task to someone else
    reassign_forbidden = client.put(
        f"/api/tasks/{task['id']}",
        json={"assigned_to": leader["user"]["id"]},
        headers=member_hdr,
    )
    assert reassign_forbidden.status_code == 403

    # Team Member CAN update status of assigned task
    status_resp = client.patch(
        f"/api/tasks/{task['id']}/status",
        json={"status": "Completed"},
        headers=member_hdr,
    )
    assert status_resp.status_code == 200
    assert status_resp.json()["status"] == "Completed"
    assert status_resp.json()["completed_at"] is not None

    # Dashboard & Report reflect real DB data (100% completed)
    dash = client.get("/api/reports/dashboard", headers=leader_hdr).json()
    assert dash["kpis"]["total_projects"] == 1
    assert dash["kpis"]["completed_tasks"] == 1

    proj_report = client.get(f"/api/reports/project/{project['id']}", headers=leader_hdr).json()
    assert proj_report["completion_percentage"] == 100.0

    # PDF & CSV export
    csv_resp = client.get(f"/api/reports/project/{project['id']}/export/csv", headers=leader_hdr)
    assert csv_resp.status_code == 200
    assert "Design PostgreSQL Schema" in csv_resp.text

    pdf_resp = client.get(f"/api/reports/project/{project['id']}/export/pdf", headers=leader_hdr)
    assert pdf_resp.status_code == 200
    assert pdf_resp.content[:4] == b"%PDF"


def test_ai_structured_validation_and_missing_key_handling(client):
    leader = register_user(client, "AI Tester", "aitester@example.com")
    hdr = auth_header(leader["access_token"])

    # Without GEMINI_API_KEY, AI endpoint returns explicit 503 message
    no_key_resp = client.post(
        "/api/ai/generate-plan",
        json={
            "project_description": "Hospital Management System with 4 members in 20 days",
            "team_size": 4,
            "duration_days": 20,
        },
        headers=hdr,
    )
    assert no_key_resp.status_code == 503
    assert "GEMINI_API_KEY" in no_key_resp.json()["detail"]

    # Mocked Gemini client returns valid structured JSON validated by Pydantic
    mock_plan_json = """
    {
      "summary": "20-day phased delivery plan for Hospital Management System.",
      "phases": ["Phase 1: Architecture", "Phase 2: Core Modules", "Phase 3: Testing"],
      "tasks": [
        {
          "title": "Design Patient Schema",
          "description": "Define tables for patients and appointments",
          "phase": "Phase 1: Architecture",
          "priority": "High",
          "estimated_hours": 6,
          "duration_days": 2,
          "dependencies": [],
          "suggested_deadline": "2026-12-02"
        }
      ],
      "milestones": [
        {
          "title": "Database Ready",
          "description": "Schema and migrations complete",
          "due_date": "2026-12-03"
        }
      ],
      "schedule_notes": "Reserves 3 days for QA.",
      "warnings": []
    }
    """

    class FakeModels:
        def generate_content(self, **kwargs):
            return SimpleNamespace(text=mock_plan_json, usage_metadata=None)

    class FakeClient:
        models = FakeModels()

    with patch("app.services.ai_service._get_gemini_client", return_value=(FakeClient(), "gemini-3.8-flash")):
        plan_resp = client.post(
            "/api/ai/generate-plan",
            json={
                "project_description": "Hospital Management System with 4 members in 20 days",
                "team_size": 4,
                "duration_days": 20,
            },
            headers=hdr,
        )
        assert plan_resp.status_code == 200
        body = plan_resp.json()
        assert len(body["phases"]) == 3
        assert body["tasks"][0]["title"] == "Design Patient Schema"


def test_ai_chatbot_tool_execution_and_conversation_memory(client):
    leader = register_user(client, "Leader One", "leader1@example.com")
    member = register_user(client, "Member Two", "member2@example.com")
    leader_hdr = auth_header(leader["access_token"])
    member_hdr = auth_header(member["access_token"])

    team = client.post("/api/teams", json={"name": "AI Dev Team"}, headers=leader_hdr).json()
    inv = client.post(
        f"/api/teams/{team['id']}/invite",
        json={"email": "member2@example.com", "role": "Team Member"},
        headers=leader_hdr,
    ).json()
    client.post("/api/teams/join", json={"token": inv["token"]}, headers=member_hdr)

    project = client.post(
        "/api/projects",
        json={"name": "E-Commerce Portal", "team_id": team["id"], "status": "Active"},
        headers=leader_hdr,
    ).json()

    # Simulate Gemini returning a function call to create_task, then final text response
    fc_call = SimpleNamespace(
        name="create_task",
        args={"title": "Design Login Page", "priority": "High", "project_id": project["id"]},
    )
    first_resp = SimpleNamespace(
        function_calls=[fc_call],
        candidates=[SimpleNamespace(content=SimpleNamespace(role="model", parts=[]))],
        text=None,
        usage_metadata=None,
    )
    second_resp = SimpleNamespace(
        function_calls=[],
        candidates=[],
        text="I created the task **Design Login Page** with High priority in E-Commerce Portal.",
        usage_metadata=SimpleNamespace(prompt_token_count=120, candidates_token_count=24, total_token_count=144),
    )

    class FakeChatModels:
        def __init__(self):
            self.calls = 0

        def generate_content(self, **kwargs):
            self.calls += 1
            return first_resp if self.calls == 1 else second_resp

    class FakeChatClient:
        def __init__(self):
            self.models = FakeChatModels()

    with patch("app.services.ai_service._get_gemini_client", return_value=(FakeChatClient(), "gemini-3.8-flash")):
        chat_resp = client.post(
            "/api/ai/chat",
            json={"message": "Create a task called Design Login Page", "project_id": project["id"]},
            headers=leader_hdr,
        )
        assert chat_resp.status_code == 200, chat_resp.text
        chat_data = chat_resp.json()
        assert "create_task" in chat_data["tool_actions_executed"]
        assert "Design Login Page" in chat_data["reply"]

    # Verify task actually exists in DB
    tasks = client.get(f"/api/tasks?project_id={project['id']}", headers=leader_hdr).json()
    assert any(t["title"] == "Design Login Page" for t in tasks)

    # Verify conversation persisted
    convos = client.get("/api/ai/conversations", headers=leader_hdr).json()
    assert len(convos) == 1
    assert len(convos[0]["messages"]) == 2


def test_optional_resend_email_delivery(monkeypatch):
    from app.core.config import get_settings
    from app.utils.notifications import send_optional_email

    assert send_optional_email("user@example.com", "Test", "Hello") is False

    monkeypatch.setenv("RESEND_API_KEY", "re_test_12345")
    get_settings.cache_clear()
    try:
        with patch("app.utils.notifications.httpx.post", return_value=SimpleNamespace(status_code=200, text="ok")) as mock_post:
            sent = send_optional_email("teammate@example.com", "Invite", "Join us")
            assert sent is True
            mock_post.assert_called_once()
    finally:
        monkeypatch.delenv("RESEND_API_KEY", raising=False)
        get_settings.cache_clear()


def test_team_chat_messages_and_permissions(client):
    leader = register_user(client, "Chat Leader", "chatleader@example.com")
    member = register_user(client, "Chat Member", "chatmember@example.com")
    outsider = register_user(client, "Chat Outsider", "chatoutsider@example.com")

    leader_hdr = auth_header(leader["access_token"])
    member_hdr = auth_header(member["access_token"])
    outsider_hdr = auth_header(outsider["access_token"])

    team = client.post("/api/teams", json={"name": "Comms Squad"}, headers=leader_hdr).json()
    inv = client.post(
        f"/api/teams/{team['id']}/invite",
        json={"email": "chatmember@example.com", "role": "Team Member"},
        headers=leader_hdr,
    ).json()
    client.post("/api/teams/join", json={"token": inv["token"]}, headers=member_hdr)

    # Team channel message
    msg_resp = client.post(
        f"/api/team-chat/{team['id']}/messages",
        json={"content": "Hey team, ready for standup?"},
        headers=leader_hdr,
    )
    assert msg_resp.status_code == 201, msg_resp.text
    first_msg = msg_resp.json()
    assert first_msg["sender_name"] == "Chat Leader"

    # Reply to specific message + send a GIF
    reply_resp = client.post(
        f"/api/team-chat/{team['id']}/messages",
        json={"content": "Yes, joining now!", "reply_to_id": first_msg["id"]},
        headers=member_hdr,
    )
    assert reply_resp.status_code == 201, reply_resp.text
    assert reply_resp.json()["reply_to"]["id"] == first_msg["id"]
    assert reply_resp.json()["reply_to"]["sender_name"] == "Chat Leader"

    gif_resp = client.post(
        f"/api/team-chat/{team['id']}/messages",
        json={
            "content": "Party",
            "message_type": "gif",
            "gif_url": "https://fonts.gstatic.com/s/e/notoemoji/latest/1f389/512.gif",
        },
        headers=leader_hdr,
    )
    assert gif_resp.status_code == 201, gif_resp.text
    assert gif_resp.json()["message_type"] == "gif"

    # Member sees all 3 channel messages and marks channel as read
    list_resp = client.get(f"/api/team-chat/{team['id']}/messages", headers=member_hdr)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 3

    read_resp = client.post(f"/api/team-chat/{team['id']}/read", json={}, headers=member_hdr)
    assert read_resp.status_code == 200
    receipts = client.get(f"/api/team-chat/{team['id']}/receipts", headers=leader_hdr).json()
    assert len(receipts) == 1
    assert receipts[0]["user_id"] == member["user"]["id"]

    # Direct message creates notification and is isolated from general channel
    dm_resp = client.post(
        f"/api/team-chat/{team['id']}/messages",
        json={"content": "Can you check the API logs?", "recipient_id": member["user"]["id"]},
        headers=leader_hdr,
    )
    assert dm_resp.status_code == 201

    dm_list = client.get(
        f"/api/team-chat/{team['id']}/messages?dm_user_id={leader['user']['id']}",
        headers=member_hdr,
    )
    assert dm_list.status_code == 200
    assert len(dm_list.json()) == 1
    assert dm_list.json()[0]["content"] == "Can you check the API logs?"

    # General channel still has only the 3 channel messages (DM is isolated)
    assert len(client.get(f"/api/team-chat/{team['id']}/messages", headers=member_hdr).json()) == 3

    # DM read receipt works and is visible to leader
    assert client.post(
        f"/api/team-chat/{team['id']}/read",
        json={"dm_user_id": leader["user"]["id"]},
        headers=member_hdr,
    ).status_code == 200
    dm_receipts = client.get(
        f"/api/team-chat/{team['id']}/receipts?dm_user_id={member['user']['id']}",
        headers=leader_hdr,
    ).json()
    assert len(dm_receipts) == 1
    assert dm_receipts[0]["user_id"] == member["user"]["id"]

    # Outsider is forbidden from reading or posting
    assert client.get(f"/api/team-chat/{team['id']}/messages", headers=outsider_hdr).status_code == 403
    assert (
        client.post(
            f"/api/team-chat/{team['id']}/messages",
            json={"content": "Intruder"},
            headers=outsider_hdr,
        ).status_code
        == 403
    )

    # Online status endpoint works for team members
    online_resp = client.get(f"/api/team-chat/{team['id']}/online", headers=member_hdr)
    assert online_resp.status_code == 200
    assert "online_users" in online_resp.json()

    # Call invite endpoint creates incoming_call notification and pending_invite fallback
    call_resp = client.post(
        f"/api/team-chat/{team['id']}/call-invite",
        json={"mode": "video", "target_user_id": member["user"]["id"]},
        headers=leader_hdr,
    )
    assert call_resp.status_code == 200
    assert call_resp.json()["notified_count"] == 1

    member_notifs = client.get("/api/notifications", headers=member_hdr).json()
    assert any(n["type"] == "incoming_call" for n in member_notifs)

    pending_resp = client.get(f"/api/team-chat/{team['id']}/online", headers=member_hdr).json()
    assert pending_resp["pending_invite"]["from_user"]["user_id"] == leader["user"]["id"]
    assert pending_resp["pending_invite"]["mode"] == "video"

    # WebSocket real-time signaling & presence handshake
    with client.websocket_connect(f"/api/ws/teams/{team['id']}?token={leader['access_token']}") as ws_leader:
        presence_msg = ws_leader.receive_json()
        assert presence_msg["type"] == "presence"
        assert leader["user"]["id"] in presence_msg["online_users"]

        ws_leader.send_json({"type": "ping"})
        pong = ws_leader.receive_json()
        assert pong["type"] == "pong"

    # ICE servers endpoint & CORS cross-origin preflight
    ice_resp = client.get("/api/team-chat/ice-servers", headers=leader_hdr)
    assert ice_resp.status_code == 200
    assert len(ice_resp.json()["iceServers"]) >= 2

    cors_resp = client.options(
        "/api/auth/login",
        headers={
            "Origin": "https://team-mate-preview.vercel.app",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert cors_resp.status_code == 200
    assert cors_resp.headers.get("access-control-allow-origin") == "https://team-mate-preview.vercel.app"

