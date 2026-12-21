from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import (AuditLog, Budget, Expense, LoginAttempt, Message, Override, Profile,
                        RecoveryPlan, User)


def _row(obj, exclude: tuple[str, ...] = ()) -> dict:
    out = {}
    for col in obj.__table__.columns:
        if col.name in exclude:
            continue
        value = getattr(obj, col.name)
        out[col.name] = value.isoformat() if isinstance(value, (date, datetime)) else value
    return out


def _all(db: Session, model, user_id: int) -> list:
    return list(db.scalars(select(model).where(model.user_id == user_id)))


def export_user_data(db: Session, user_id: int) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise LookupError("user not found")
    profile = db.get(Profile, user_id)
    budgets = []
    for b in _all(db, Budget, user_id):
        row = _row(b)
        row["limits"] = [_row(l) for l in b.limits]
        budgets.append(row)
    return {
        "user": _row(user, exclude=("password_hash",)),
        "profile": _row(profile) if profile else None,
        "budgets": budgets,
        "expenses": [_row(e) for e in _all(db, Expense, user_id)],
        "audit_logs": [_row(a) for a in _all(db, AuditLog, user_id)],
        "overrides": [_row(o) for o in _all(db, Override, user_id)],
        "messages": [_row(m) for m in _all(db, Message, user_id)],
        "recovery_plans": [_row(p) for p in _all(db, RecoveryPlan, user_id)],
    }


def delete_user_data(db: Session, user_id: int) -> None:
    user = db.get(User, user_id)
    if user is None:
        return
    db.execute(delete(LoginAttempt).where(LoginAttempt.key.startswith(f"{user.email}|", autoescape=True)))
    db.delete(user)  # ORM cascades remove every owned row
    db.commit()
