import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.security import encrypt_token, decrypt_token, verify_telegram_secret

client = TestClient(app)

def test_token_encryption():
    secret = "oauth-refresh-token-xyz-123"
    encrypted = encrypt_token(secret)
    assert encrypted != secret
    assert len(encrypted) > 20
    decrypted = decrypt_token(encrypted)
    assert decrypted == secret

def test_telegram_secret_verification():
    assert verify_telegram_secret("my-secret", "my-secret") is True
    assert verify_telegram_secret("bad-secret", "my-secret") is False
    assert verify_telegram_secret("", "my-secret") is False

def test_health_check_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "healthy"

def test_tasks_crud_cycle():
    # 1. Create task
    res_create = client.post("/v1/tasks", json={
        "title": "CRUD Test Task",
        "type": "deadline",
        "priority": "high"
    })
    assert res_create.status_code == 200
    task_id = res_create.json()["task_id"]

    # 2. Update status
    res_update = client.patch(f"/v1/tasks/{task_id}", json={
        "status": "done"
    })
    assert res_update.status_code == 200
    assert res_update.json()["new_status"] == "done"

    # 3. Delete task
    res_del = client.delete(f"/v1/tasks/{task_id}")
    assert res_del.status_code == 200

def test_one_click_data_erasure():
    from app.models.database import SessionLocal
    from app.models.entities import ConnectorModel, User
    db = SessionLocal()
    saved_conns = [
        ConnectorModel(
            id=c.id, user_id=c.user_id, type=c.type, name=c.name,
            status=c.status, encrypted_tokens=c.encrypted_tokens, scopes=c.scopes
        )
        for c in db.query(ConnectorModel).all()
    ]
    saved_user = db.query(User).filter_by(id="default-user").first()
    saved_chat_id = saved_user.telegram_chat_id if saved_user else None
    db.close()

    # Insert a dummy task
    client.post("/v1/tasks", json={"title": "Temporary Task"})
    # Call data erasure endpoint
    res = client.delete("/v1/me/data")
    assert res.status_code == 200
    assert res.json()["status"] == "all_user_data_erased"

    # Verify tasks are empty
    res_tasks = client.get("/v1/tasks")
    assert len(res_tasks.json()) == 0

    # Restore connectors so test execution does not sever developer's live bot
    if saved_conns or saved_chat_id:
        db = SessionLocal()
        for sc in saved_conns:
            db.add(sc)
        if saved_chat_id:
            u = db.query(User).filter_by(id="default-user").first()
            if u:
                u.telegram_chat_id = saved_chat_id
        db.commit()
        db.close()
