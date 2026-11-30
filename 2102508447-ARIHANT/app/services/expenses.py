from __future__ import annotations

import re
from datetime import date

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.categories import CATEGORIES, KINDS
from app.models import AuditLog, Expense, Override
from app.money import MAX_PAISE
from app.periods import month_range
from app.services.profile import get_profile

_EDITABLE = {"amount_paise", "category", "kind", "spent_on", "merchant", "note",
             "kind_reason", "kind_confidence"}


def normalise_merchant(text: str) -> str:
    """Lowercase, drop digits and punctuation, collapse spaces: 'SWIGGY*Order 123' -> 'swiggy order'."""
    cleaned = re.sub(r"[^a-z\s]", " ", text.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def snapshot(e: Expense) -> dict:
    return {
        "id": e.id, "amount_paise": e.amount_paise, "category": e.category, "kind": e.kind,
        "kind_reason": e.kind_reason, "kind_confidence": e.kind_confidence,
        "merchant": e.merchant, "note": e.note, "spent_on": e.spent_on.isoformat(),
        "source": e.source,
    }


def _public(snap: dict) -> dict:
    """What a webhook receiver is told about an expense (no model-confidence internals)."""
    return {k: snap[k] for k in ("id", "amount_paise", "category", "kind", "merchant", "note", "spent_on", "source")}


def _notify(db: Session, user_id: int, event: str, e: Expense, previous: dict | None = None) -> None:
    if e.source == "sample":
        return
    from app.services import webhooks
    data = {"expense": _public(snapshot(e))}
    if previous is not None:
        data["previous"] = _public(previous)
    webhooks.emit(db, user_id, event, data)


def _validate(*, amount_paise=None, category=None, kind=None, spent_on=None) -> None:
    if amount_paise is not None:
        if not isinstance(amount_paise, int) or isinstance(amount_paise, bool):
            raise ValueError("Amount must be a whole number of paise.")
        if amount_paise <= 0:
            raise ValueError("Amount must be greater than zero.")
        if amount_paise > MAX_PAISE:
            raise ValueError("Amount is above the ₹1 crore limit.")
    if category is not None and category not in CATEGORIES:
        raise ValueError(f"Unknown category: {category}")
    if kind is not None and kind not in KINDS:
        raise ValueError(f"Unknown kind: {kind}")
    if spent_on is not None and not isinstance(spent_on, date):
        raise ValueError("Date is invalid.")


def _audit(db: Session, user_id: int, entity_id: int, action: str,
           before: dict | None, after: dict | None) -> None:
    db.add(AuditLog(user_id=user_id, entity="expense", entity_id=entity_id, action=action,
                    before=before, after=after))


def _get_own(db: Session, user_id: int, expense_id: int) -> Expense:
    e = db.scalars(select(Expense).where(Expense.id == expense_id,
                                         Expense.user_id == user_id)).first()
    if e is None:
        raise LookupError("expense not found")
    return e


def add_expense(db: Session, user_id: int, *, amount_paise: int, category: str, kind: str,
                spent_on: date, merchant: str | None = None, note: str | None = None,
                kind_reason: str | None = None, kind_confidence: float | None = None,
                source: str = "manual") -> Expense:
    _validate(amount_paise=amount_paise, category=category, kind=kind, spent_on=spent_on)
    e = Expense(user_id=user_id, amount_paise=amount_paise, category=category, kind=kind,
                spent_on=spent_on, merchant=(merchant or None) and merchant.strip()[:120],
                note=(note[:2000] if note else note), kind_reason=kind_reason, kind_confidence=kind_confidence,
                source=source)
    db.add(e)
    db.flush()
    _audit(db, user_id, e.id, "create", None, snapshot(e))
    db.commit()
    _notify(db, user_id, "expense.created", e)
    return e


def _upsert_override(db: Session, user_id: int, merchant: str, category: str, kind: str) -> None:
    key = normalise_merchant(merchant)
    if not key:
        return
    o = db.scalars(select(Override).where(Override.user_id == user_id,
                                          Override.merchant_key == key)).first()
    if o is None:
        db.add(Override(user_id=user_id, merchant_key=key, category=category, kind=kind))
    else:
        o.category, o.kind = category, kind


def update_expense(db: Session, user_id: int, expense_id: int, **fields) -> Expense:
    unknown = set(fields) - _EDITABLE
    if unknown:
        raise ValueError(f"Cannot edit: {sorted(unknown)}")
    _validate(amount_paise=fields.get("amount_paise"), category=fields.get("category"),
              kind=fields.get("kind"), spent_on=fields.get("spent_on"))
    e = _get_own(db, user_id, expense_id)
    before = snapshot(e)
    for key, value in fields.items():
        setattr(e, key, value)
    changed_label = (e.category, e.kind) != (before["category"], before["kind"])
    if changed_label and e.merchant:
        _upsert_override(db, user_id, e.merchant, e.category, e.kind)
    _audit(db, user_id, e.id, "update", before, snapshot(e))
    db.commit()
    _notify(db, user_id, "expense.updated", e, previous=before)
    return e


def delete_expense(db: Session, user_id: int, expense_id: int) -> None:
    e = _get_own(db, user_id, expense_id)
    before = snapshot(e)
    db.delete(e)
    _audit(db, user_id, expense_id, "delete", before, None)
    db.commit()
    if before.get("source") != "sample":
        from app.services import webhooks
        webhooks.emit(db, user_id, "expense.deleted", {"expense": _public(before)})


def list_expenses(db: Session, user_id: int, *, month: str | None = None,
                  category: str | None = None, kind: str | None = None,
                  search: str | None = None, limit: int = 100) -> list[Expense]:
    q = select(Expense).where(Expense.user_id == user_id)
    if month:
        profile = get_profile(db, user_id)
        start, end = month_range(month, profile.month_start_day if profile else 1)
        q = q.where(Expense.spent_on >= start, Expense.spent_on < end)
    if category:
        q = q.where(Expense.category == category)
    if kind:
        q = q.where(Expense.kind == kind)
    if search:
        s = search.lower()
        q = q.where(or_(func.lower(func.coalesce(Expense.merchant, "")).contains(s, autoescape=True),
                        func.lower(func.coalesce(Expense.note, "")).contains(s, autoescape=True)))
    q = q.order_by(Expense.spent_on.desc(), Expense.id.desc()).limit(limit)
    return list(db.scalars(q))
