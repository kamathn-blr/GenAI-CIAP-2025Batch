"""API keys and the read-only REST API."""
from datetime import date

from sqlalchemy import select

from app.models import ApiKey
from app.services import apikeys, expenses, profile
from tests.helpers import sign_up

TODAY = date(2026, 11, 7)


def _user_with_data(client, db, email="a@example.com"):
    sign_up(client, email)
    from app.models import User
    user = db.scalars(select(User).where(User.email == email)).one()
    profile.save_profile(db, user.id, display_name="Asha", monthly_income_paise=5_000_000)
    expenses.add_expense(db, user.id, amount_paise=45_000, category="Dining", kind="want",
                         spent_on=TODAY, merchant=f"cafe-of-{email}")
    return user


def _key(db, user, name="test"):
    row, raw = apikeys.create_key(db, user.id, name)
    return raw


def test_key_is_shown_once_and_only_a_hash_is_stored(db, make_user):
    u = make_user()
    row, raw = apikeys.create_key(db, u.id, "laptop")
    assert raw.startswith("ec_") and len(raw) > 30
    stored = db.scalars(select(ApiKey)).one()
    assert raw not in (stored.key_hash, stored.prefix, stored.name)
    assert raw.startswith(stored.prefix) and len(stored.prefix) < len(raw)


def test_at_most_five_active_keys(db, make_user):
    u = make_user()
    for i in range(5):
        apikeys.create_key(db, u.id, f"k{i}")
    try:
        apikeys.create_key(db, u.id, "k6")
        assert False, "sixth key should be refused"
    except ValueError:
        pass
    first = apikeys.list_keys(db, u.id)[0]
    assert apikeys.revoke_key(db, u.id, first.id) is True
    apikeys.create_key(db, u.id, "replacement")      # revoking frees a slot


def test_cannot_revoke_someone_elses_key(db, make_user):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    row, _ = apikeys.create_key(db, a.id, "mine")
    assert apikeys.revoke_key(db, b.id, row.id) is False
    assert apikeys.authenticate(db, _raw_for(db, a)) is not None


def _raw_for(db, user):
    return apikeys.create_key(db, user.id, "again")[1]


def test_authenticate_rejects_garbage_and_revoked(db, make_user):
    u = make_user()
    row, raw = apikeys.create_key(db, u.id, "k")
    assert apikeys.authenticate(db, raw).id == u.id
    assert apikeys.authenticate(db, "ec_nope") is None
    assert apikeys.authenticate(db, "") is None
    assert apikeys.authenticate(db, "x" * 5000) is None
    apikeys.revoke_key(db, u.id, row.id)
    assert apikeys.authenticate(db, raw) is None


def test_api_requires_a_key(client, db):
    assert client.get("/api/v1/export").status_code == 401
    assert client.post("/api/v1/export").status_code == 401
    assert client.get("/api/v1/export", headers={"Authorization": "Bearer ec_wrong"}).status_code == 401


def test_a_login_cookie_alone_does_not_open_the_api(client, db):
    _user_with_data(client, db)            # signed in by cookie
    assert client.get("/api/v1/export").status_code == 401


def test_key_in_the_url_is_not_accepted(client, db):
    u = _user_with_data(client, db)
    raw = _key(db, u)
    client.cookies.clear()
    assert client.get(f"/api/v1/export?api_key={raw}").status_code == 401


def test_post_with_key_returns_the_complete_data(client, db):
    u = _user_with_data(client, db)
    raw = _key(db, u)
    client.cookies.clear()
    r = client.post("/api/v1/export", headers={"Authorization": f"Bearer {raw}"})
    assert r.status_code == 200
    body = r.json()
    assert body["user"]["email"] == "a@example.com"
    assert "password_hash" not in str(body)
    assert any(e["amount_paise"] == 45_000 for e in body["expenses"])
    assert set(body) >= {"user", "profile", "budgets", "expenses", "audit_logs", "messages"}


def test_get_and_x_api_key_header_also_work(client, db):
    u = _user_with_data(client, db)
    raw = _key(db, u)
    client.cookies.clear()
    assert client.get("/api/v1/export", headers={"X-API-Key": raw}).status_code == 200
    assert client.get("/api/v1/export", headers={"Authorization": f"Bearer {raw}"}).status_code == 200


def test_a_key_only_ever_returns_its_owners_data(client, db):
    a = _user_with_data(client, db, "a@example.com")
    client.cookies.clear()
    b = _user_with_data(client, db, "b@example.com")
    raw_a = _key(db, a)
    client.cookies.clear()
    for path in ("/api/v1/export", "/api/v1/expenses", "/api/v1/me", "/api/v1/summary"):
        text = client.get(path, headers={"Authorization": f"Bearer {raw_a}"}).text
        assert "b@example.com" not in text
        assert "cafe-of-b@example.com" not in text
        assert "a@example.com" in text or path == "/api/v1/summary"


def test_a_revoked_key_stops_working(client, db):
    u = _user_with_data(client, db)
    row, raw = apikeys.create_key(db, u.id, "k")
    client.cookies.clear()
    assert client.get("/api/v1/me", headers={"X-API-Key": raw}).status_code == 200
    apikeys.revoke_key(db, u.id, row.id)
    assert client.get("/api/v1/me", headers={"X-API-Key": raw}).status_code == 401


def test_expenses_endpoint_filters_and_caps(client, db):
    u = _user_with_data(client, db)
    expenses.add_expense(db, u.id, amount_paise=10_000, category="Transport", kind="need", spent_on=TODAY)
    raw = _key(db, u)
    client.cookies.clear()
    h = {"X-API-Key": raw}
    assert len(client.get("/api/v1/expenses", headers=h).json()["expenses"]) == 2
    only = client.get("/api/v1/expenses?category=Dining", headers=h).json()["expenses"]
    assert [e["category"] for e in only] == ["Dining"]
    assert client.get("/api/v1/expenses?limit=1", headers=h).json()["count"] == 1
    assert client.get("/api/v1/expenses?limit=99999999", headers=h).status_code == 422


def test_summary_endpoint_uses_the_requested_month(client, db):
    u = _user_with_data(client, db)
    raw = _key(db, u)
    client.cookies.clear()
    r = client.get("/api/v1/summary?month=2026-11", headers={"X-API-Key": raw})
    assert r.status_code == 200 and r.json()["month"] == "2026-11"
    assert r.json()["spent_paise"] == 45_000
    assert client.get("/api/v1/summary?month=garbage", headers={"X-API-Key": raw}).status_code == 422


def test_rate_limit_per_key(client, db, monkeypatch):
    monkeypatch.setattr(apikeys, "MAX_PER_MINUTE", 3)
    u = _user_with_data(client, db)
    raw = _key(db, u)
    client.cookies.clear()
    codes = [client.get("/api/v1/me", headers={"X-API-Key": raw}).status_code for _ in range(5)]
    assert codes == [200, 200, 200, 429, 429]
    r = client.get("/api/v1/me", headers={"X-API-Key": raw})
    assert r.headers.get("retry-after")


def test_settings_page_creates_lists_and_revokes_keys(client, db):
    u = _user_with_data(client, db)
    r = client.post("/settings/api-keys", data={"name": "my script"})
    assert r.status_code == 200
    raw = next(w for w in r.text.replace("<", " ").replace(">", " ").split() if w.startswith("ec_") and len(w) > 30)
    page = client.get("/settings").text
    assert raw not in page and "my script" in page          # shown once, never again
    row = db.scalars(select(ApiKey)).one()
    assert client.post(f"/settings/api-keys/{row.id}/revoke", follow_redirects=False).status_code == 303
    assert apikeys.authenticate(db, raw) is None


def test_settings_key_creation_validates_the_name(client, db):
    _user_with_data(client, db)
    assert client.post("/settings/api-keys", data={"name": ""}).status_code == 400
    assert client.post("/settings/api-keys", data={"name": "x" * 200}).status_code == 400


def test_deleting_the_account_removes_keys_webhooks_and_whatsapp_links(db, make_user, monkeypatch):
    from app.models import Webhook, WhatsappCode, WhatsappLink, WebhookDelivery
    from app.services import account, webhooks, whatsapp
    monkeypatch.setattr(webhooks, "_resolve", lambda host: ["93.184.216.34"])
    monkeypatch.setattr(webhooks, "_send", lambda url, body, headers: 200)
    u = make_user()
    apikeys.create_key(db, u.id, "k")
    hook = webhooks.create_webhook(db, u.id, "https://example.org/h")
    webhooks.send_test(db, u.id, hook.id)
    whatsapp.create_link_code(db, u.id)
    db.add(WhatsappLink(user_id=u.id, phone_hash="h" * 64))
    db.commit()
    account.delete_user_data(db, u.id)
    for model in (ApiKey, Webhook, WebhookDelivery, WhatsappCode, WhatsappLink):
        assert db.scalars(select(model)).all() == [], model.__name__
