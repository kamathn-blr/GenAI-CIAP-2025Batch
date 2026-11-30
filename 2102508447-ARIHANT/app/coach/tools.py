from __future__ import annotations

import logging
import re
from datetime import date

from sqlalchemy.orm import Session

from app.categories import CATEGORIES, KINDS
from app.coach.classifier import classify_expense
from app.llm.base import LLMClient
from app.money import format_inr, parse_amount_text
from app.services import expenses as expense_svc
from app.services import profile as profile_svc
from app.services import recovery as recovery_svc
from app.services.summary import month_summary

log = logging.getLogger(__name__)
MAX_ITEMS = 20
LIST_LIMIT = 25
_MONTH = re.compile(r"\d{4}-(0[1-9]|1[0-2])")


def _fn(name: str, description: str, properties: dict, required: list[str] | None = None) -> dict:
    return {"type": "function", "function": {
        "name": name, "description": description,
        "parameters": {"type": "object", "properties": properties,
                       "required": required or []}}}


_MONTH_PROP = {"type": "string", "description": "YYYY-MM; default current"}

TOOL_SCHEMAS: list[dict] = [
    _fn("log_expenses",
        "Record expenses the person mentioned; amount_text exactly as written.",
        {"items": {"type": "array", "items": {"type": "object", "properties": {
            "description": {"type": "string"},
            "amount_text": {"type": "string", "description": "e.g. '450', 'rs 1.5k'"},
            "date": {"type": "string", "description": "YYYY-MM-DD; omit for today"},
            "merchant": {"type": "string"}}, "required": ["description", "amount_text"]}}},
        ["items"]),
    _fn("get_month_summary",
        "Month totals, budget left, per-day left, Need/Want/Regret split, category use, warnings.",
        {"month": _MONTH_PROP}),
    _fn("list_expenses", "Recent expenses with ids.",
        {"month": _MONTH_PROP, "category": {"type": "string", "enum": list(CATEGORIES)},
         "kind": {"type": "string", "enum": list(KINDS)}, "search": {"type": "string"}}),
    _fn("update_expense", "Change an expense.",
        {"expense_id": {"type": "integer"}, "category": {"type": "string", "enum": list(CATEGORIES)},
         "kind": {"type": "string", "enum": list(KINDS)}, "amount_text": {"type": "string"},
         "date": {"type": "string"}, "merchant": {"type": "string"}}, ["expense_id"]),
    _fn("delete_expense", "Delete one expense by id.", {"expense_id": {"type": "integer"}},
        ["expense_id"]),
    _fn("flag_regret", "Mark a regret; only when the person says it was a mistake.",
        {"expense_id": {"type": "integer"}}, ["expense_id"]),
    _fn("get_profile", "Background, income, fixed costs, savings goal.", {}),
    _fn("set_budget", "Set this period's total limit and optional category limits.",
        {"total_amount_text": {"type": "string"},
         "category_limits": {"type": "object", "additionalProperties": {"type": "string"},
                             "description": "category to amount text"}},
        ["total_amount_text"]),
    _fn("propose_recovery_plan",
        "Create or fetch a recovery plan after an overspend or regret; numbers are calculated.", {}),
    _fn("respond_to_plan", "Record the answer to a recovery plan.",
        {"plan_id": {"type": "integer"},
         "status": {"type": "string", "enum": ["accepted", "adjusted", "dismissed"]},
         "daily_cap_text": {"type": "string", "description": "new daily limit"}},
        ["plan_id", "status"]),
]


def _expense_dict(e) -> dict:
    return {"id": e.id, "date": e.spent_on.isoformat(), "amount": format_inr(e.amount_paise),
            "amount_paise": e.amount_paise, "merchant": e.merchant, "note": e.note,
            "category": e.category, "kind": e.kind, "reason": e.kind_reason, "source": e.source}


def _parse_date(raw, today: date) -> date:
    if raw in (None, ""):
        return today
    try:
        d = date.fromisoformat(str(raw))
    except ValueError as exc:
        raise ValueError(f"'{raw}' is not a valid date (use YYYY-MM-DD).") from exc
    if d > today:
        raise ValueError("That date is in the future.")
    return d


def _amount(raw) -> int:
    paise = parse_amount_text(str(raw or ""))
    if paise is None:
        raise ValueError("No amount found.")
    return paise


def _expense_id(args: dict) -> int:
    try:
        return int(args["expense_id"])
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError("expense_id is required.") from exc


def _month(args: dict, db, user_id, today) -> str:
    month = args.get("month") or profile_svc.current_month(db, user_id, today)
    if not isinstance(month, str) or not _MONTH.fullmatch(month):
        raise ValueError("month must look like 2026-11.")
    return month


def log_expenses(db: Session, user_id: int, today: date, llm: LLMClient, args: dict) -> dict:
    items = args.get("items")
    if not isinstance(items, list) or not items:
        return {"error": "items must be a non-empty list."}
    if len(items) > MAX_ITEMS:
        return {"error": f"Too many items at once (max {MAX_ITEMS})."}
    results, saved = [], 0
    for i, item in enumerate(items):
        try:
            if not isinstance(item, dict):
                raise ValueError("Item must be an object.")
            description = str(item.get("description") or "").strip()
            if not description:
                raise ValueError("Description is required.")
            paise = _amount(item.get("amount_text"))
            spent_on = _parse_date(item.get("date"), today)
            merchant = (str(item["merchant"]).strip() or None) if item.get("merchant") else None
            c = classify_expense(db, user_id, llm, description=description, amount_paise=paise,
                                 merchant=merchant, today=spent_on)
            e = expense_svc.add_expense(
                db, user_id, amount_paise=paise, category=c.category, kind=c.kind,
                spent_on=spent_on, merchant=merchant, note=description, kind_reason=c.reason,
                kind_confidence=c.confidence, source="chat")
        except ValueError as exc:
            results.append({"index": i, "status": "rejected", "reason": str(exc),
                            "description": str(item.get("description", "")) if isinstance(item, dict) else ""})
            continue
        saved += 1
        results.append({"index": i, "status": "saved", "expense_id": e.id,
                        "amount": format_inr(paise), "category": e.category, "kind": e.kind,
                        "reason": c.reason, "date": spent_on.isoformat(),
                        "needs_review": c.confidence < 0.5})
    return {"results": results, "saved_count": saved, "rejected_count": len(items) - saved}


def get_month_summary(db, user_id, today, llm, args) -> dict:
    return month_summary(db, user_id, _month(args, db, user_id, today), today).as_dict()


def list_expenses(db, user_id, today, llm, args) -> dict:
    month = args.get("month")
    if month is not None and not (isinstance(month, str) and _MONTH.fullmatch(month)):
        return {"error": "month must look like 2026-11."}
    rows = expense_svc.list_expenses(
        db, user_id, month=month or profile_svc.current_month(db, user_id, today),
        category=args.get("category"), kind=args.get("kind"), search=args.get("search"),
        limit=LIST_LIMIT + 1)
    return {"expenses": [_expense_dict(e) for e in rows[:LIST_LIMIT]],
            "count": min(len(rows), LIST_LIMIT), "truncated": len(rows) > LIST_LIMIT}


def update_expense(db, user_id, today, llm, args) -> dict:
    fields: dict = {}
    if args.get("category"):
        fields["category"] = args["category"]
    if args.get("kind"):
        fields["kind"] = args["kind"]
    if args.get("merchant"):
        fields["merchant"] = str(args["merchant"])[:120]
    if args.get("amount_text"):
        fields["amount_paise"] = _amount(args["amount_text"])
    if args.get("date"):
        fields["spent_on"] = _parse_date(args["date"], today)
    try:
        e = expense_svc.update_expense(db, user_id, _expense_id(args), **fields)
    except LookupError:
        return {"error": "Expense not found."}
    return {"expense": _expense_dict(e)}


def delete_expense(db, user_id, today, llm, args) -> dict:
    try:
        expense_svc.delete_expense(db, user_id, _expense_id(args))
    except LookupError:
        return {"error": "Expense not found."}
    return {"deleted": True}


def flag_regret(db, user_id, today, llm, args) -> dict:
    try:
        e = expense_svc.update_expense(db, user_id, _expense_id(args), kind="regret",
                                       kind_reason="You flagged this as a regret.")
    except LookupError:
        return {"error": "Expense not found."}
    return {"expense": _expense_dict(e)}


def get_profile(db, user_id, today, llm, args) -> dict:
    p = profile_svc.get_profile(db, user_id)
    if p is None:
        return {"profile": None, "note": "No profile set yet."}
    return {"profile": {
        "name": p.display_name, "background": p.background,
        "monthly_income": format_inr(p.monthly_income_paise),
        "fixed_costs": format_inr(p.fixed_costs_paise),
        "savings_goal": format_inr(p.savings_goal_paise),
        "month_start_day": p.month_start_day}}


def set_budget(db, user_id, today, llm, args) -> dict:
    total = _amount(args.get("total_amount_text"))
    raw_limits = args.get("category_limits") or {}
    if not isinstance(raw_limits, dict):
        return {"error": "category_limits must be an object."}
    limits = {c: _amount(v) for c, v in raw_limits.items()}
    month = profile_svc.current_month(db, user_id, today)
    b = profile_svc.set_budget(db, user_id, month, total, limits, today=today)
    return {"budget": {"month": month, "total": format_inr(b.total_limit_paise),
                       "limits": {l.category: format_inr(l.limit_paise) for l in b.limits}}}


def _plan_dict(plan) -> dict:
    days = (plan.end_date - plan.start_date).days + 1
    return {"id": plan.id, "status": plan.status, "category": plan.category,
            "daily_cap": format_inr(plan.daily_cap_paise), "daily_cap_paise": plan.daily_cap_paise,
            "days": days, "start": plan.start_date.isoformat(), "end": plan.end_date.isoformat(),
            "summary": plan.summary}


def propose_recovery_plan(db, user_id, today, llm, args) -> dict:
    plan = recovery_svc.propose_plan(db, user_id, today)
    if plan is None:
        return {"plan": None, "reason": "No overspend or recent regret to recover from, a plan "
                                        "was offered recently, or no budget is set."}
    return {"plan": _plan_dict(plan)}


def respond_to_plan(db, user_id, today, llm, args) -> dict:
    cap = _amount(args["daily_cap_text"]) if args.get("daily_cap_text") else None
    try:
        plan = recovery_svc.set_plan_status(db, user_id, int(args.get("plan_id", 0)),
                                            str(args.get("status")), cap)
    except LookupError:
        return {"error": "Plan not found."}
    return {"plan": _plan_dict(plan)}


EXECUTORS = {
    "log_expenses": log_expenses, "get_month_summary": get_month_summary,
    "list_expenses": list_expenses, "update_expense": update_expense,
    "delete_expense": delete_expense, "flag_regret": flag_regret,
    "get_profile": get_profile, "set_budget": set_budget,
    "propose_recovery_plan": propose_recovery_plan, "respond_to_plan": respond_to_plan,
}


def execute_tool(db: Session, user_id: int, today: date, llm: LLMClient, name: str,
                 args: dict) -> dict:
    fn = EXECUTORS.get(name)
    if fn is None:
        return {"error": "unknown_tool"}
    if not isinstance(args, dict) or "_error" in args:
        return {"error": "invalid_arguments"}
    if "user_id" in args:
        log.warning("tool %s was called with a user_id argument; ignored", name)
        args = {k: v for k, v in args.items() if k != "user_id"}
    try:
        return fn(db, user_id, today, llm, args)
    except ValueError as exc:
        db.rollback()
        return {"error": str(exc)}
    except Exception:  # never let a tool crash the turn
        db.rollback()
        log.exception("tool %s failed", name)
        return {"error": "internal_error"}
