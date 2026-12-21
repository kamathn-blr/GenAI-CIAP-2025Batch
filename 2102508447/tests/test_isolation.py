"""Every service function that takes user_id must be covered here."""
import inspect
from datetime import date

import pytest

from app.models import Expense
from app.services import account, expenses, profile, recovery, summary

TODAY = date(2026, 11, 7)


def _seed(db, user):
    profile.save_profile(db, user.id, display_name=user.email, monthly_income_paise=100)
    profile.set_budget(db, user.id, "2026-11", 1000, {"Dining": 10}, today=TODAY)
    expenses.add_expense(db, user.id, amount_paise=500, category="Dining", kind="want",
                         spent_on=TODAY, merchant=f"shop-of-{user.email}")


# name -> callable(db, user_id) returning something we can scan for foreign data
CASES = {
    "expenses.list_expenses": lambda db, uid: expenses.list_expenses(db, uid),
    "profile.get_profile": lambda db, uid: [profile.get_profile(db, uid)],
    "profile.get_budget": lambda db, uid: [profile.get_budget(db, uid, "2026-11")],
    "account.export_user_data": lambda db, uid: [account.export_user_data(db, uid)],
    "recovery.plan_checkin": lambda db, uid: [recovery.plan_checkin(db, uid, TODAY)],
    "summary.month_summary": lambda db, uid: [summary.month_summary(db, uid, "2026-11", TODAY)],
    "summary.daily_spend": lambda db, uid: summary.daily_spend(db, uid, "2026-11", TODAY),
}

# Functions needing an object id are covered by dedicated tests (test_expenses.py).
EXEMPT = {
    "expenses.add_expense", "expenses.update_expense", "expenses.delete_expense",
    "profile.save_profile", "profile.set_budget", "profile.current_month",
    "account.delete_user_data", "recovery.propose_plan", "recovery.set_plan_status",
    # importer: covered by test_importer.py (duplicate check ignores other users; commit writes only for user_id)
    "importer.build_preview", "importer.commit_import",
    # api keys: covered by test_api.py (revoke refuses other users' keys; keys only authenticate their owner)
    "apikeys.create_key", "apikeys.list_keys", "apikeys.revoke_key", "apikeys.active_count",
    # webhooks: covered by test_webhooks.py (events reach only the owner's hooks; other users can't test/rotate/delete)
    "webhooks.list_webhooks", "webhooks.recent_deliveries", "webhooks.create_webhook", "webhooks.delete_webhook",
    "webhooks.rotate_secret", "webhooks.send_test", "webhooks.resend", "webhooks.emit",
    # whatsapp: covered by test_whatsapp.py (codes/links are per user; one number never serves two accounts)
    "whatsapp.create_link_code", "whatsapp.is_linked", "whatsapp.unlink_user",
    # sample data: covered by test_sample.py (never touches another user, only source="sample" rows)
    "sample.load_sample_data", "sample.remove_sample_data", "sample.sample_state",
}
# coach/classifier.classify_expense is user-scoped too; see tests/test_classifier.py.


@pytest.mark.parametrize("name", sorted(CASES))
def test_service_never_returns_another_users_data(db, make_user, name):
    a, b = make_user("a@example.com"), make_user("b@example.com")
    _seed(db, a)
    _seed(db, b)
    result = CASES[name](db, a.id)
    text = str(result)
    assert "b@example.com" not in text
    for obj in result:
        if hasattr(obj, "user_id"):
            assert obj.user_id == a.id


def test_every_user_scoped_service_function_is_registered():
    import app.services as pkg
    import importlib
    import pkgutil

    found = set()
    for mod in pkgutil.iter_modules(pkg.__path__):
        m = importlib.import_module(f"app.services.{mod.name}")
        for fname, fn in inspect.getmembers(m, inspect.isfunction):
            if fn.__module__ == m.__name__ and not fname.startswith("_") \
                    and "user_id" in inspect.signature(fn).parameters:
                found.add(f"{mod.name}.{fname}")
    assert found <= set(CASES) | EXEMPT, f"unregistered: {sorted(found - set(CASES) - EXEMPT)}"
