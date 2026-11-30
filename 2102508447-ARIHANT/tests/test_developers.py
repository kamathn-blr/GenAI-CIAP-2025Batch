from tests.helpers import sign_up


def test_docs_are_public_and_show_the_real_host_and_the_three_integrations(client):
    r = client.get("/developers")
    assert r.status_code == 200
    t = r.text
    assert "testserver" in t                                   # examples use this site's own address
    assert "Authorization: Bearer" in t and "/api/v1/export" in t
    assert "X-ExpenseCoach-Signature" in t and "expense.created" in t
    assert "WhatsApp" in t and "ec_" in t


def test_docs_never_contain_secrets_or_a_real_key(client):
    t = client.get("/developers").text
    assert "whsec_" not in t.replace("whsec_…", "")
    assert "dev-only-change-me" not in t


def test_docs_also_render_inside_the_app_when_logged_in(client):
    sign_up(client)
    r = client.get("/developers")
    assert r.status_code == 200 and "Settings" in r.text and "sidebar" in r.text
