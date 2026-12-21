from app.models import User

def test_user_registration(client):
    res = client.post("/api/auth/register", json={
        "username": "alice",
        "email": "alice@example.com",
        "password": "password123",
        "full_name": "Alice Wonderland"
    })
    assert res.status_code == 201
    data = res.get_json()
    assert data["success"] is True
    assert "token" in data["data"]
    assert data["data"]["user"]["username"] == "alice"
    assert data["data"]["user"]["email"] == "alice@example.com"

def test_user_duplicate_registration(client):
    client.post("/api/auth/register", json={
        "username": "alice",
        "email": "alice@example.com",
        "password": "password123"
    })
    res = client.post("/api/auth/register", json={
        "username": "alice",
        "email": "another@example.com",
        "password": "password123"
    })
    assert res.status_code == 409
    assert "Username is already taken" in res.get_json()["error"]

def test_user_login_success(client):
    client.post("/api/auth/register", json={
        "username": "bob",
        "email": "bob@example.com",
        "password": "secretpassword"
    })
    res = client.post("/api/auth/login", json={
        "identifier": "bob@example.com",
        "password": "secretpassword"
    })
    assert res.status_code == 200
    data = res.get_json()
    assert data["success"] is True
    assert "token" in data["data"]

def test_user_login_invalid_credentials(client):
    res = client.post("/api/auth/login", json={
        "identifier": "nonexistent",
        "password": "wrong"
    })
    assert res.status_code == 401

def test_protected_route_without_token(client):
    res = client.get("/api/auth/me")
    assert res.status_code == 401

def test_protected_route_with_token(client, auth_headers):
    res = client.get("/api/auth/me", headers=auth_headers)
    assert res.status_code == 200
    data = res.get_json()
    assert data["data"]["user"]["username"] == "testuser"
