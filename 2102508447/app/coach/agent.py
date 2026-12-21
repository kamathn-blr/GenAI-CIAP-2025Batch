from __future__ import annotations

import json
import re
import logging
import time
from dataclasses import dataclass, field
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.onboarding import OCCUPATION_LABELS, goal_labels
from app.coach.prompt_loader import load_system_prompt
from app.coach.tools import TOOL_SCHEMAS, execute_tool
from app.coach.verify import find_ungrounded, records_text
from app.llm.base import LLMClient, LLMError
from app.models import Message, User
from app.money import format_inr
from app.services.profile import current_month, get_profile
from app.services.summary import month_summary

log = logging.getLogger(__name__)
MAX_ROUNDS = 5
HISTORY = 10
DEADLINE_SECONDS = 50.0
UNAVAILABLE = "The coach is unavailable right now. Your data is safe."
TROUBLE = "I'm having trouble finishing that request. Please try rephrasing it."


@dataclass
class TurnResult:
    reply: str
    tool_results: list[dict] = field(default_factory=list)
    provider: str = ""
    degraded: bool = False
    prompt_version: str = ""


def build_context(db: Session, user: User, today: date) -> dict:
    p = get_profile(db, user.id)
    summary = month_summary(db, user.id, current_month(db, user.id, today), today)
    person = None
    if p is not None:
        person = {"name": p.display_name, "background": p.background,
                  "monthly_income": format_inr(p.monthly_income_paise),
                  "fixed_costs": format_inr(p.fixed_costs_paise),
                  "savings_goal": format_inr(p.savings_goal_paise)}
        if p.occupation:
            person["occupation"] = OCCUPATION_LABELS.get(p.occupation, p.occupation)
        if p.goals:
            person["goals"] = goal_labels(p.goals)
    return {
        "today": today.isoformat(),
        "person": person,
        "this_period": summary.as_dict(),
    }


def _history(db: Session, user_id: int) -> list[dict]:
    rows = db.scalars(select(Message).where(Message.user_id == user_id)
                      .order_by(Message.id.desc()).limit(HISTORY)).all()
    return [{"role": m.role, "content": m.content} for m in reversed(rows)]


def _saved_summary(tool_results: list[dict]) -> str:
    lines = []
    for tr in tool_results:
        res = tr["result"]
        if tr["name"] == "log_expenses":
            lines += [f"Saved {r['amount']} as {r['category']} ({r['kind']})."
                      for r in res.get("results", []) if r.get("status") == "saved"]
        elif tr["name"] in {"update_expense", "delete_expense", "flag_regret", "set_budget"} \
                and "error" not in res:
            lines.append("Your change was saved.")
    return " ".join(lines)


BULK_DELETE_RE = re.compile(
    r"\b(delete|remove|erase|wipe|clear)\b[^.?!]{0,40}\b(all|every|everything|each|whole|entire)\b"
    r"|\b(all|every|everything)\b[^.?!]{0,30}\b(delete|remove|erase|wipe)", re.I)
BULK_DELETE_ERROR = ("Bulk deletion isn't allowed. Ask the person which single entry to delete and confirm it.")
TOO_MANY_EDITS_ERROR = "Too many changes in one message. Ask the person to confirm further changes."
MAX_EDITS_PER_TURN = 3      # update_expense / flag_regret / set_budget combined
EDIT_TOOLS = {"update_expense", "flag_regret", "set_budget"}
ONE_DELETE_ERROR = "Only one deletion per message. Ask the person to confirm each further deletion."

MUTATING_TOOLS = {"log_expenses", "update_expense", "delete_expense", "flag_regret", "set_budget"}


def compact_context(node):
    """What the model reads: drop raw `*paise` duplicates, nulls and empty lists (it quotes the
    formatted strings anyway). The number checker keeps using the full context, so this only
    saves tokens (Groq's free tier is 8,000 tokens a minute)."""
    if isinstance(node, dict):
        out = {}
        for k, v in node.items():
            if k == "paise" or k.endswith("_paise") or v is None or v == [] or v == {}:
                continue
            out[k] = compact_context(v)
        return out
    if isinstance(node, list):
        return [compact_context(v) for v in node]
    return node


def _system_message(system, context: dict) -> dict:
    return {"role": "system", "content":
            system.text + "\n\n# Current context (fresh from the database; authoritative)\n"
            + json.dumps(compact_context(context), ensure_ascii=False, separators=(",", ":"))}


def run_turn(db: Session, user: User, text: str, llm: LLMClient, today: date) -> TurnResult:
    system = load_system_prompt()
    context = build_context(db, user, today)
    messages = [_system_message(system, context)]
    messages += _history(db, user.id)
    messages.append({"role": "user", "content": text})

    started = time.monotonic()
    deletes_done = 0
    edits_done = 0
    tool_results: list[dict] = []
    provider = ""
    corrected = False
    for _ in range(MAX_ROUNDS):
        remaining = DEADLINE_SECONDS - (time.monotonic() - started)
        if remaining < 3:
            break
        try:
            reply = llm.chat(messages, tools=TOOL_SCHEMAS, timeout=min(25.0, remaining))
        except LLMError as exc:
            log.warning("turn degraded: %s", exc)
            saved = _saved_summary(tool_results)
            return TurnResult((saved + " " if saved else "") + UNAVAILABLE, tool_results,
                              provider, True, system.version)
        provider = reply.provider or provider
        if not reply.tool_calls:
            content = (reply.content or "").strip() or TROUBLE
            bad = find_ungrounded(content, tool_results, text, context)
            if not bad:
                return TurnResult(content, tool_results, provider, False, system.version)
            if not corrected:
                corrected = True
                messages.append({"role": "assistant", "content": content})
                messages.append({"role": "user", "content": (
                    "[automatic check] Your last reply contained figures that are not in the "
                    f"tool results or context: {', '.join(bad)}. Rewrite it using only figures "
                    "from tool results or context (call a tool if you need data), or say you "
                    "don't have that data and ask for it.")})
                continue
            saved = _saved_summary(tool_results)
            fallback = ("I can't confirm that number right now. Here is what your records show: "
                        + records_text(context["this_period"]))
            return TurnResult((saved + " " if saved else "") + fallback, tool_results, provider,
                              False, system.version)
        messages.append({"role": "assistant", "content": reply.content, "tool_calls": [
            {"id": c.id, "type": "function",
             "function": {"name": c.name, "arguments": json.dumps(c.arguments)}}
            for c in reply.tool_calls]})
        for c in reply.tool_calls:
            if c.name == "delete_expense" and BULK_DELETE_RE.search(text):
                result = {"error": BULK_DELETE_ERROR}      # injected or bulk wording: refuse in code
            elif c.name == "delete_expense" and deletes_done >= 1:
                result = {"error": ONE_DELETE_ERROR}
            elif c.name in EDIT_TOOLS and edits_done >= MAX_EDITS_PER_TURN:
                result = {"error": TOO_MANY_EDITS_ERROR}   # a poisoned note cannot mass-edit records
            else:
                result = execute_tool(db, user.id, today, llm, c.name, c.arguments)
                if c.name == "delete_expense" and "error" not in result:
                    deletes_done += 1
                if c.name in EDIT_TOOLS and "error" not in result:
                    edits_done += 1
            tool_results.append({"name": c.name, "args": c.arguments, "result": result})
            messages.append({"role": "tool", "tool_call_id": c.id,
                             "content": json.dumps(result, ensure_ascii=False)})
        if any(c.name in MUTATING_TOOLS for c in reply.tool_calls):
            # Figures computed before the change (daily allowance, remaining...) are now stale:
            # refresh the context for both the model and the number checker.
            context = build_context(db, user, today)
            messages[0] = _system_message(system, context)
    saved = _saved_summary(tool_results)
    # Ran out of rounds: say so, but still give the verified figures instead of a bare "rephrase it".
    context = build_context(db, user, today)
    return TurnResult((saved + " " if saved else "") + TROUBLE + " Here is what your records show: "
                      + records_text(context["this_period"]), tool_results, provider, False,
                      system.version)
