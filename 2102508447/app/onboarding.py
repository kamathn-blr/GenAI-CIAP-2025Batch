"""Choices offered during first-run setup (and on the Budget page). Keys are stored, labels are shown."""
from __future__ import annotations

OCCUPATIONS = [
    ("student", "Student"),
    ("salaried", "Salaried employee"),
    ("freelancer", "Freelancer or self-employed"),
    ("business", "Business owner"),
    ("homemaker", "Homemaker"),
    ("other", "Something else"),
]
GOALS = [
    ("save_more", "Save more each month"),
    ("spend_less", "Spend less on wants"),
    ("pay_debt", "Pay off a loan or card"),
    ("emergency", "Build an emergency fund"),
    ("big_purchase", "Save for a big purchase"),
    ("track", "Just see where it goes"),
]
OCCUPATION_LABELS = dict(OCCUPATIONS)
GOAL_LABELS = dict(GOALS)


def clean_goals(values) -> list[str]:
    """Validate a list of goal keys (order of GOALS, no duplicates). Raises ValueError for unknown keys."""
    chosen = set(values or [])
    unknown = chosen - set(GOAL_LABELS)
    if unknown:
        raise ValueError("Pick goals from the list.")
    return [k for k, _ in GOALS if k in chosen]


def goal_labels(stored: str | None) -> list[str]:
    return [GOAL_LABELS[k] for k in (stored or "").split(",") if k in GOAL_LABELS]
