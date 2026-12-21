from app.categories import CATEGORIES, KINDS
from app.config import get_settings


def test_categories_and_kinds_are_the_spec_lists():
    assert len(CATEGORIES) == 14
    assert "EMI & Loans" in CATEGORIES and "Other" in CATEGORIES
    assert KINDS == ("need", "want", "regret")


def test_settings_read_environment(monkeypatch):
    monkeypatch.setenv("LLM_PRIMARY", "gemini")
    get_settings.cache_clear()
    assert get_settings().llm_primary == "gemini"
    get_settings.cache_clear()
