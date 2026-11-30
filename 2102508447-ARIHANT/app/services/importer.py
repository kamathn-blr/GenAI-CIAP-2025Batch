"""CSV bank-statement import: parse -> preview (classified, de-duplicated) -> confirm.

Nothing is written until commit_import. Statement text is untrusted data: it is only ever
passed to the model as JSON inside a user message, never inside instructions.
"""
from __future__ import annotations

import csv
import io
import json
import re
import time
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.categories import CATEGORIES, KINDS
from app.coach.prompt_loader import load_prompt
from app.llm.base import LLMClient, LLMError
from app.models import AuditLog, Expense, Override, User
from app.money import MAX_PAISE, format_inr, to_paise
from app.periods import today_for
from app.services.expenses import _validate, normalise_merchant, snapshot
from app.services.profile import get_profile

MAX_BYTES = 1_000_000          # "1 MB": serverless request limits
MAX_ROWS = 2000
BATCH = 25                     # unique descriptions per model call
LLM_BUDGET_SECONDS = 35.0      # stay well inside the 60 s function limit
MAX_TEXT = 200


class StatementError(ValueError):
    """A problem with the uploaded file, worded for the end user."""


@dataclass
class ParsedStatement:
    columns: list[str]
    rows: list[dict]
    suggested_mapping: dict[str, str | None]
    csv_text: str = ""


@dataclass
class PreviewRow:
    date: date | None
    description: str
    amount_paise: int
    category: str = "Other"
    kind: str = "want"
    reason: str = ""
    is_duplicate: bool = False
    error: str | None = None


@dataclass
class ImportResult:
    saved: int = 0
    skipped_duplicates: int = 0
    rejected: int = 0
    messages: list[str] = field(default_factory=list)


# ---------------------------------------------------------------- parsing

def _decode(data: bytes) -> str:
    if len(data) > MAX_BYTES:
        raise StatementError("That file is over 1 MB. Export a shorter date range and try again.")
    if not data.strip():
        raise StatementError("That file is empty.")
    if data.startswith(b"%PDF"):
        raise StatementError("That looks like a PDF. Only CSV files are supported; export your statement as CSV.")
    if data.startswith(b"PK\x03\x04") or data.startswith(b"\xd0\xcf\x11\xe0"):
        raise StatementError("That looks like an Excel file. Save it as CSV first, then upload it.")
    if b"\x00" in data:
        raise StatementError("That looks like a binary file, not a CSV.")
    for enc in ("utf-8-sig", "cp1252"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    raise StatementError("Couldn't read the file's text encoding. Save it as UTF-8 CSV and retry.")


def _delimiter(first_line: str) -> str:
    counts = {d: first_line.count(d) for d in (",", ";", "\t", "|")}
    best = max(counts, key=counts.get)
    return best if counts[best] else ","


_DATE_FORMATS = ("%d/%m/%Y", "%d-%m-%Y", "%Y-%m-%d", "%d/%m/%y", "%d-%m-%y", "%d %b %Y", "%d-%b-%Y",
                 "%d %B %Y", "%Y/%m/%d", "%d.%m.%Y")


def _parse_date(text: str) -> date:
    text = text.strip()
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"'{text[:30]}' is not a date I can read")


_GUESS = {
    "date": ("date", "txn date", "transaction date", "value date", "posting date", "tran date"),
    "description": ("description", "narration", "details", "particulars", "remarks", "merchant", "memo",
                    "transaction remarks", "payee"),
    "amount": ("amount", "transaction amount", "amt", "value"),
    "debit": ("debit", "withdrawal", "withdrawals", "dr", "debit amount", "withdrawal amt."),
    "credit": ("credit", "deposit", "deposits", "cr", "credit amount", "deposit amt."),
    "type": ("type", "dr/cr", "cr/dr", "transaction type", "txn type", "debit/credit", "credit/debit"),
}


def _suggest(columns: list[str]) -> dict[str, str | None]:
    low = {c: c.strip().lower() for c in columns}
    out: dict[str, str | None] = {}
    for key, names in _GUESS.items():
        out[key] = next((c for c in columns if low[c] in names), None)
    if out["debit"] or out["credit"]:
        out["amount"] = out["amount"] if not (out["debit"] and out["credit"]) else None
    return out


def parse_statement(data: bytes) -> ParsedStatement:
    text = _decode(data)
    lines = [ln for ln in text.splitlines() if ln.strip()]
    if not lines:
        raise StatementError("That file is empty.")
    delim = _delimiter(lines[0])
    reader = csv.reader(io.StringIO("\n".join(lines)), delimiter=delim)
    try:
        table = [r for r in reader if any(cell.strip() for cell in r)]
    except csv.Error as exc:
        raise StatementError(f"That doesn't look like a valid CSV ({exc}).") from exc
    if not table:
        raise StatementError("That file is empty.")
    header = [h.strip() or f"column {i + 1}" for i, h in enumerate(table[0])]
    seen: dict[str, int] = {}
    for i, h in enumerate(header):  # make duplicate headers unique
        seen[h] = seen.get(h, 0) + 1
        if seen[h] > 1:
            header[i] = f"{h} ({seen[h]})"
    body = table[1:]
    if not body:
        raise StatementError("That file has a header but no transactions.")
    if len(body) > MAX_ROWS:
        raise StatementError(f"That file has more than {MAX_ROWS:,} rows. Export a shorter date range.")
    rows = [{header[i]: (r[i].strip() if i < len(r) else "") for i in range(len(header))} for r in body]
    return ParsedStatement(columns=header, rows=rows, suggested_mapping=_suggest(header), csv_text=text)


# ---------------------------------------------------------------- amounts

_AMT_CLEAN = re.compile(r"(?i)(₹|rs\.?|inr|\s)")


def _amount(raw: str) -> tuple[int, str] | None:
    """Return (paise magnitude, sign): sign is 'neg' (written negative), 'dr', 'cr' or '' (unsigned); None if blank."""
    s = (raw or "").strip()
    if not s or s in {"-", "--", "NA", "N/A"}:
        return None
    sign = ""
    low = s.lower()
    if low.endswith("cr") or low.endswith("cr."):
        sign, s = "cr", s[: s.lower().rfind("c")]
    elif low.endswith("dr") or low.endswith("dr."):
        sign, s = "dr", s[: s.lower().rfind("d")]
    neg = s.strip().startswith("-") or (s.strip().startswith("(") and s.strip().endswith(")"))
    s = _AMT_CLEAN.sub("", s).replace(",", "").strip("()-+")
    try:
        value = Decimal(s)
    except InvalidOperation:
        raise ValueError(f"'{raw[:30]}' is not an amount")
    if neg:
        sign = sign or "neg"
        value = abs(value)
    paise = to_paise(value)
    return paise, sign


# ---------------------------------------------------------------- classification

def _dup_key(d: date, paise: int, description: str) -> tuple:
    """Exact key: keeps reference numbers, so UPI/4471/SWIGGY and UPI/9902/SWIGGY stay different."""
    return (d, paise, re.sub(r"\s+", " ", description.lower()).strip())


def _loose_key(d: date, paise: int, description: str) -> tuple:
    return (d, paise, normalise_merchant(description))


def _person_block(db: Session, user_id: int) -> dict:
    p = get_profile(db, user_id)
    return {"background": p.background if p else None,
            "monthly_income": format_inr(p.monthly_income_paise) if p else None,
            "fixed_costs": format_inr(p.fixed_costs_paise) if p else None,
            "savings_goal": format_inr(p.savings_goal_paise) if p else None}


def _json_obj(raw: str | None) -> dict | None:
    if not raw:
        return None
    m = re.search(r"\{.*\}", raw, re.DOTALL)
    if not m:
        return None
    try:
        data = json.loads(m.group(0))
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


_DEFAULT = ("Other", "want", "Not auto-classified; please check")


def _classify_batch(llm: LLMClient, person: dict, past: list[dict],
                    items: list[dict]) -> dict[int, tuple[str, str, str]]:
    payload = {"person": person, "past_choices": past, "items": items}
    messages = [{"role": "system", "content": load_prompt("classifier_batch").text},
                {"role": "user", "content": json.dumps(payload, ensure_ascii=False)}]
    try:
        reply = llm.chat(messages, temperature=0.0)
    except LLMError:
        return {}
    data = _json_obj(reply.content)
    out: dict[int, tuple[str, str, str]] = {}
    for res in (data or {}).get("results", []) if isinstance((data or {}).get("results"), list) else []:
        if not isinstance(res, dict):
            continue
        i = res.get("i")
        if not isinstance(i, int):
            continue
        kind = res.get("kind") if res.get("kind") in ("need", "want") else "want"   # never regret
        cat = res.get("category") if res.get("category") in CATEGORIES else "Other"
        out[i] = (cat, kind, str(res.get("reason") or "")[:120])
    return out


def _classify_all(db: Session, user_id: int, llm: LLMClient,
                  descriptions: dict[str, str]) -> dict[str, tuple[str, str, str]]:
    """descriptions: normalised key -> a representative raw description. Returns key -> (cat, kind, reason)."""
    result: dict[str, tuple[str, str, str]] = {}
    overrides = {o.merchant_key: o for o in db.scalars(select(Override).where(Override.user_id == user_id))}
    todo: list[tuple[str, str]] = []
    for key, raw in descriptions.items():
        o = overrides.get(key)
        if o is not None:
            result[key] = (o.category, o.kind if o.kind in KINDS else "want", "Your earlier choice")
        else:
            todo.append((key, raw))
    if not todo:
        return result
    person = _person_block(db, user_id)
    past = [{"merchant": o.merchant_key, "category": o.category, "kind": o.kind}
            for o in list(overrides.values())[:5]]
    started = time.monotonic()
    for start in range(0, len(todo), BATCH):
        chunk = todo[start:start + BATCH]
        if time.monotonic() - started > LLM_BUDGET_SECONDS:
            for key, _ in chunk:
                result[key] = _DEFAULT
            continue
        items = [{"i": n, "description": raw[:MAX_TEXT]} for n, (_, raw) in enumerate(chunk)]
        got = _classify_batch(llm, person, past, items)
        for n, (key, _) in enumerate(chunk):
            result[key] = got.get(n, _DEFAULT)
    return result


# ---------------------------------------------------------------- preview

def _existing_keys(db: Session, user_id: int) -> tuple[set[tuple], set[tuple]]:
    """(exact keys of every stored expense, loose keys of expenses NOT created by an import)."""
    rows = db.execute(select(Expense.spent_on, Expense.amount_paise, Expense.merchant, Expense.note,
                             Expense.source).where(Expense.user_id == user_id))
    exact, loose = set(), set()
    for spent_on, paise, merchant, note, source in rows:
        text = merchant or note or ""
        exact.add(_dup_key(spent_on, paise, text))
        if source != "import":
            loose.add(_loose_key(spent_on, paise, text))
    return exact, loose


def build_preview(db: Session, user_id: int, llm: LLMClient, parsed: ParsedStatement,
                  mapping: dict[str, str | None]) -> list[PreviewRow]:
    cols = set(parsed.columns)
    date_col, desc_col = mapping.get("date"), mapping.get("description")
    amt_col, debit_col, credit_col = mapping.get("amount"), mapping.get("debit"), mapping.get("credit")
    if not date_col or date_col not in cols:
        raise StatementError("Pick which column holds the date.")
    if not desc_col or desc_col not in cols:
        raise StatementError("Pick which column holds the description.")
    use_split = bool(debit_col and debit_col in cols)
    if not use_split and not (amt_col and amt_col in cols):
        raise StatementError("Pick the amount column (or the debit column).")
    for c in (amt_col, debit_col, credit_col):
        if c and c not in cols:
            raise StatementError(f"Column '{c}' isn't in the file.")

    type_col = mapping.get("type") if mapping.get("type") in cols else None
    direction = mapping.get("direction") or "auto"
    negatives = positives = 0
    if not use_split:
        for r in parsed.rows:
            try:
                a = _amount(r.get(amt_col, ""))
            except ValueError:
                continue
            if a and a[1] in ("neg", "dr"):
                negatives += 1
            elif a and a[1] == "":
                positives += 1
    # Automatic direction: the sign used by FEWER rows is the money coming in. A card statement has many
    # positive purchases and a few negative payments; a bank statement is the reverse.
    auto_card_style = 0 < negatives < positives

    def is_spend(sign: str, type_text: str) -> bool:
        t = (type_text or "").strip().lower()
        if t.startswith(("cr", "credit")):
            return False
        if t.startswith(("dr", "debit", "db")):
            return True
        if sign == "cr":
            return False
        if sign == "dr":
            return True
        if direction == "positive_is_spend":      # credit-card style: purchases +, payments/refunds -
            return sign == ""
        if direction == "negative_is_spend":      # bank style: spending -, money in +
            return sign == "neg"
        if auto_card_style:
            return sign == ""
        return sign == "neg" or (sign == "" and negatives == 0)

    today = today_for(get_profile(db, user_id).timezone if get_profile(db, user_id) else "Asia/Kolkata")
    out: list[PreviewRow] = []
    for r in parsed.rows:
        desc = re.sub(r"\s+", " ", r.get(desc_col, "")).strip()[:MAX_TEXT]
        try:
            if use_split:
                a = _amount(r.get(debit_col, ""))
                if a is None:
                    continue                       # credit-only row: not an expense
            else:
                a = _amount(r.get(amt_col, ""))
                if a is None:
                    continue
                if not is_spend(a[1], r.get(type_col, "") if type_col else ""):
                    continue                       # money in (or a card payment/refund)
            paise = a[0]
        except ValueError as exc:
            out.append(PreviewRow(None, desc, 0, error=str(exc)))
            continue
        row = PreviewRow(None, desc, paise)
        try:
            row.date = _parse_date(r.get(date_col, ""))
            if row.date > today:
                raise ValueError("Date is in the future")
            if row.date.year < 2000:
                raise ValueError("Date is too far in the past")
            if not desc:
                raise ValueError("Description is empty")
            _validate(amount_paise=paise, spent_on=row.date)
        except ValueError as exc:
            row.error = str(exc)
        out.append(row)

    valid = [r for r in out if r.error is None]
    reps: dict[str, str] = {}
    for r in valid:
        key = normalise_merchant(r.description) or r.description.lower()
        reps.setdefault(key, r.description)
    classes = _classify_all(db, user_id, llm, reps)
    exact, loose = _existing_keys(db, user_id)
    for r in valid:
        key = normalise_merchant(r.description) or r.description.lower()
        r.category, r.kind, r.reason = classes.get(key, _DEFAULT)
        dk = _dup_key(r.date, r.amount_paise, r.description)
        r.is_duplicate = dk in exact or _loose_key(r.date, r.amount_paise, r.description) in loose
        exact.add(dk)
    return out


# ---------------------------------------------------------------- commit

def commit_import(db: Session, user_id: int, rows: list[PreviewRow]) -> ImportResult:
    """Save the rows the user confirmed. Re-validates every row; skips anything already stored."""
    res = ImportResult()
    # Serialise concurrent confirmations for this user (row lock on Postgres; a no-op on SQLite):
    # without it two parallel submits both pass the duplicate check and both insert.
    db.scalars(select(User.id).where(User.id == user_id).with_for_update()).first()
    existing, loose_existing = _existing_keys(db, user_id)
    profile = get_profile(db, user_id)
    today = today_for(profile.timezone if profile else "Asia/Kolkata")
    for r in rows:
        if r.error is not None or r.date is None:
            res.rejected += 1
            continue
        try:
            _validate(amount_paise=r.amount_paise, category=r.category, kind=r.kind, spent_on=r.date)
            if r.date > today or r.date.year < 2000:
                raise ValueError("date out of range")
            if not r.description.strip():
                raise ValueError("empty description")
        except ValueError as exc:
            res.rejected += 1
            res.messages.append(str(exc))
            continue
        if (r.is_duplicate or _dup_key(r.date, r.amount_paise, r.description) in existing
                or _loose_key(r.date, r.amount_paise, r.description) in loose_existing):
            res.skipped_duplicates += 1
            continue
        e = Expense(user_id=user_id, amount_paise=r.amount_paise, category=r.category, kind=r.kind,
                    spent_on=r.date, merchant=r.description.strip()[:120],
                    kind_reason=(r.reason or None), source="import")
        db.add(e)
        db.flush()
        db.add(AuditLog(user_id=user_id, entity="expense", entity_id=e.id, action="create",
                        before=None, after=snapshot(e)))
        res.saved += 1
    db.commit()
    if res.saved:
        from app.services import webhooks
        webhooks.emit(db, user_id, "import.completed", {
            "saved": res.saved, "skipped_duplicates": res.skipped_duplicates, "rejected": res.rejected})
    return res
