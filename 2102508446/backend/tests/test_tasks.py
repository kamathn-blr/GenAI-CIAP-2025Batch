from datetime import datetime, timezone, timedelta

def test_create_and_get_tasks(client, auth_headers):
    # Create task
    res = client.post("/api/tasks", headers=auth_headers, json={
        "title": "Finish Database Schema",
        "description": "ER diagram and normalization",
        "subject": "DBMS",
        "priority": "High",
        "deadline": (datetime.now(timezone.utc) + timedelta(days=2)).isoformat(),
        "estimated_duration": 120,
        "subtasks": [{"title": "Draw ERD"}, {"title": "Normalize to 3NF"}]
    })
    assert res.status_code == 201
    task_id = res.get_json()["data"]["id"]

    # Get task list
    list_res = client.get("/api/tasks", headers=auth_headers)
    assert list_res.status_code == 200
    tasks = list_res.get_json()["data"]
    assert len(tasks) == 1
    assert tasks[0]["title"] == "Finish Database Schema"
    assert len(tasks[0]["subtasks"]) == 2

    # Toggle subtask
    subtask_id = tasks[0]["subtasks"][0]["id"]
    st_res = client.patch(f"/api/tasks/subtasks/{subtask_id}/toggle", headers=auth_headers)
    assert st_res.status_code == 200
    assert st_res.get_json()["data"]["is_completed"] is True

def test_task_user_isolation(client, auth_headers, other_user_headers):
    # User 1 creates task
    res = client.post("/api/tasks", headers=auth_headers, json={
        "title": "Private Task 1",
        "subject": "Algorithms"
    })
    task_id = res.get_json()["data"]["id"]

    # User 2 tries to access User 1's task
    get_res = client.get(f"/api/tasks/{task_id}", headers=other_user_headers)
    assert get_res.status_code == 404

    # User 2 lists tasks - should see 0 tasks
    list_res = client.get("/api/tasks", headers=other_user_headers)
    assert len(list_res.get_json()["data"]) == 0

def test_assignment_crud_and_urgency(client, auth_headers):
    due = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    res = client.post("/api/assignments", headers=auth_headers, json={
        "title": "Machine Learning Lab 1",
        "subject": "AI/ML",
        "description": "Implement linear regression from scratch",
        "submission_deadline": due,
        "difficulty": "Hard",
        "priority": "Critical"
    })
    assert res.status_code == 201
    assign_id = res.get_json()["data"]["id"]
    assert res.get_json()["data"]["urgency"] == "within_3_days"

    # Update progress
    p_res = client.patch(f"/api/assignments/{assign_id}/progress", headers=auth_headers, json={
        "completion_percentage": 50
    })
    assert p_res.status_code == 200
    assert p_res.get_json()["data"]["completion_percentage"] == 50
    assert p_res.get_json()["data"]["status"] == "In Progress"

def test_dashboard_stats(client, auth_headers):
    # Dashboard stats should return structured data from DB
    res = client.get("/api/dashboard/stats", headers=auth_headers)
    assert res.status_code == 200
    data = res.get_json()["data"]
    assert "stats" in data
    assert "weekly_productivity" in data
    assert "priority_distribution" in data

def test_task_update_and_deletion(client, auth_headers):
    # Create task
    create_res = client.post("/api/tasks", headers=auth_headers, json={
        "title": "Initial Task",
        "priority": "Low"
    })
    assert create_res.status_code == 201
    task_id = create_res.get_json()["data"]["id"]

    # Update task
    update_res = client.put(f"/api/tasks/{task_id}", headers=auth_headers, json={
        "title": "Updated Task Title",
        "priority": "Critical",
        "status": "In Progress"
    })
    assert update_res.status_code == 200
    assert update_res.get_json()["data"]["title"] == "Updated Task Title"
    assert update_res.get_json()["data"]["priority"] == "Critical"
    assert update_res.get_json()["data"]["status"] == "In Progress"

    # Delete task
    del_res = client.delete(f"/api/tasks/{task_id}", headers=auth_headers)
    assert del_res.status_code == 200

    # Verify deleted
    get_res = client.get(f"/api/tasks/{task_id}", headers=auth_headers)
    assert get_res.status_code == 404

def test_invalid_input_handling(client, auth_headers):
    # Empty title should return 400
    res = client.post("/api/tasks", headers=auth_headers, json={"title": "   "})
    assert res.status_code == 400
    assert "required" in res.get_json()["error"]

    # Empty assignment title or subject should return 400
    assign_res = client.post("/api/assignments", headers=auth_headers, json={
        "title": "",
        "subject": "Math"
    })
    assert assign_res.status_code == 400

def test_assignment_deletion_and_update(client, auth_headers):
    due = (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()
    res = client.post("/api/assignments", headers=auth_headers, json={
        "title": "Term Paper",
        "subject": "Literature",
        "submission_deadline": due
    })
    assert res.status_code == 201
    assign_id = res.get_json()["data"]["id"]

    # Update
    up_res = client.put(f"/api/assignments/{assign_id}", headers=auth_headers, json={
        "title": "Term Paper Final",
        "completion_percentage": 100
    })
    assert up_res.status_code == 200
    assert up_res.get_json()["data"]["status"] == "Completed"

    # Delete
    del_res = client.delete(f"/api/assignments/{assign_id}", headers=auth_headers)
    assert del_res.status_code == 200
