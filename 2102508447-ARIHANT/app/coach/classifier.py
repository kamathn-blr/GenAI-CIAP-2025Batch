from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.categories import CATEGORIES, KINDS
from app.coach.prompt_loader import load_prompt
from app.llm.base import LLMClient, LLMError
from app.models import Override
from app.onboarding import OCCUPATION_LABELS, goal_labels
from app.money import format_inr
from app.services.expenses import normalise_merchant
from app.services.profile import get_profile

log = logging.getLogger(__name__)
REGRET_MIN_CONFIDENCE = 0.8
MAX_EXAMPLES = 5


@dataclass(frozen=True)
class Classification:
    category: str
    kind: str
    confidence: float
    reason: str


SAFE_DEFAULT = Classification("Other", "want", 0.0, "Couldn't classify automatically")


def _exact_override(db: Session, user_id: int, merchant: str | None) -> Override | None:
    key = normalise_merchant(merchant or "")
    if not key:
        return None
    return db.scalars(select(Override).where(Override.user_id == user_id,
                                             Override.merchant_key == key)).first()


def _relevant_overrides(db: Session, user_id: int, text: str) -> list[Override]:
    """Overrides whose merchant words appear in the purchase text, then the most recent others."""
    rows = list(db.scalars(select(Override).where(Override.user_id == user_id)
                           .order_by(Override.created_at.desc(), Override.id.desc()).limit(50)))
    words = set(normalise_merchant(text).split())
    related = [o for o in rows if set(o.merchant_key.split()) & words]
    others = [o for o in rows if o not in related]
    return (related + others)[:MAX_EXAMPLES]


def _parse(raw: str | None) -> dict | None:
    if not raw:
        return None
    match = re.search(r"\{.*\}", raw, re.DOTALL)
    if not match:
        return None
    try:
        data = json.loads(match.group(0))
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


def _confidence(value) -> float:
    try:
        return max(0.0, min(1.0, float(value)))
    except (TypeError, ValueError):
        return 0.0


def classify_expense(db: Session, user_id: int, llm: LLMClient, *, description: str,
                     amount_paise: int, merchant: str | None, today: date) -> Classification:
    override = _exact_override(db, user_id, merchant)
    if override is not None:
        return Classification(override.category, override.kind, 1.0, "Your earlier choice")

    profile = get_profile(db, user_id)
    person = {"background": profile.background if profile else None,
              "monthly_income": format_inr(profile.monthly_income_paise) if profile else None,
              "fixed_costs": format_inr(profile.fixed_costs_paise) if profile else None,
              "savings_goal": format_inr(profile.savings_goal_paise) if profile else None,
              "occupation": OCCUPATION_LABELS.get(profile.occupation) if profile and profile.occupation else None,
              "goals": goal_labels(profile.goals) if profile and profile.goals else None}
    past = [{"merchant": o.merchant_key, "category": o.category, "kind": o.kind}
            for o in _relevant_overrides(db, user_id, f"{description} {merchant or ''}")]
    payload = {"person": person,
               "purchase": {"description": description, "merchant": merchant,
                            "amount": format_inr(amount_paise), "date": today.isoformat()},
               "past_choices": past}
    messages = [{"role": "system", "content": load_prompt("classifier").text},
                {"role": "user", "content": json.dumps(payload, ensure_ascii=False)}]
    try:
        reply = llm.chat(messages, temperature=0.0)
    except LLMError as exc:
        log.warning("classifier fell back to default: %s", exc)
        return SAFE_DEFAULT

    data = _parse(reply.content)
    if data is None or data.get("kind") not in KINDS:
        return SAFE_DEFAULT
    category = data.get("category") if data.get("category") in CATEGORIES else "Other"
    kind = data["kind"]
    confidence = _confidence(data.get("confidence"))
    reason = str(data.get("reason") or "")[:200]
    if kind == "regret" and confidence < REGRET_MIN_CONFIDENCE:
        kind = "want"
        reason = "Might be a regret; flag it as a regret if it wasn't worth it."
    return Classification(category, kind, confidence, reason)
