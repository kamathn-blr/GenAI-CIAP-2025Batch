"""Grounding check: every rupee amount, percentage and day count in a reply must come from
this turn's tool results, the fresh context block, or the user's own message."""
from __future__ import annotations

import re
from decimal import ROUND_FLOOR, ROUND_HALF_UP, Decimal

from app.money import format_inr

_MULT = {"k": 1_000, "l": 1_00_000, "lakh": 1_00_000, "lakhs": 1_00_000,
         "cr": 1_00_00_000, "crore": 1_00_00_000}
_NUM = r"\d[\d,]*(?:\.\d+)?"
_MULT_RE = r"(?:\s*(lakhs?|crore|cr|k|l)(?![A-Za-z]))?"
RUPEE_RE = re.compile(rf"(?:₹|\bRs\.?|\bINR)\s*({_NUM}){_MULT_RE}", re.I)
PCT_RE = re.compile(r"(\d+(?:\.\d+)?)\s?(?:%|per ?cent\b)", re.I)
RUPEE_WORD_RE = re.compile(rf"({_NUM}){_MULT_RE}\s*(?:rupees?\b|/-)", re.I)
DAYS_RE = re.compile(r"\b(\d+)\s+days?\b", re.I)
BARE_RE = re.compile(rf"({_NUM}){_MULT_RE}(?![\w])", re.I)
# A run of 7+ digits with optional spaces/dashes/+ looks like a phone number. Dates, rupee amounts
# (they use commas) and anything the person typed are fine; an invented helpline is not.
PHONE_RE = re.compile(r"(?<![\d₹,.\-])\+?\d[\d \-]{5,}\d(?![\d,])")
ISO_DATE_RE = re.compile(r"\d{4}-\d{2}-\d{2}")


def _dec(raw: str, mult: str | None = None) -> Decimal:
    value = Decimal(raw.replace(",", "").rstrip("."))
    return value * _MULT[mult.lower()] if mult else value


class _Pools:
    def __init__(self) -> None:
        self.rupees: set[Decimal] = set()
        self.pct: set[Decimal] = set()
        self.days: set[Decimal] = set()

    def add_text(self, text: str) -> None:
        for m in RUPEE_RE.finditer(text):
            self.rupees.add(_dec(m.group(1).rstrip(","), m.group(2)))
        for m in PCT_RE.finditer(text):
            self.pct.add(Decimal(m.group(1)))
        for m in DAYS_RE.finditer(text):
            self.days.add(Decimal(m.group(1)))

    def add_user_text(self, text: str) -> None:
        """Whatever number the person typed is theirs to quote back, in any role."""
        self.add_text(text)
        for m in BARE_RE.finditer(text):
            try:
                value = _dec(m.group(1).rstrip(","), m.group(2))
            except ArithmeticError:
                continue
            self.rupees.add(value)
            self.pct.add(value)
            self.days.add(value)

    def walk(self, node, key: str = "") -> None:
        if isinstance(node, dict):
            for k, v in node.items():
                self.walk(v, str(k))
        elif isinstance(node, (list, tuple)):
            for v in node:
                self.walk(v, key)
        elif isinstance(node, str):
            self.add_text(node)
        elif isinstance(node, (int, float)) and not isinstance(node, bool):
            value = Decimal(str(node))
            if key.endswith("_paise"):
                self.rupees.add(value / 100)
            elif "pct" in key:
                self.pct.add(value)
            elif key in {"days_left", "days"}:
                self.days.add(value)


def _matches(value: Decimal, pool: set[Decimal], *, rounding: bool, allow_zero: bool = False) -> bool:
    if allow_zero and value == 0:
        return True
    if value in pool:
        return True
    if rounding and value == value.to_integral_value():
        one = Decimal(1)
        return any(p.quantize(one, ROUND_HALF_UP) == value or p.quantize(one, ROUND_FLOOR) == value
                   for p in pool)
    return False


def find_ungrounded(reply: str, tool_results: list[dict], user_text: str,
                    context: dict | None = None) -> list[str]:
    pools = _Pools()
    for tr in tool_results:
        pools.walk(tr.get("result", {}))
    if context:
        pools.walk(context)
    pools.add_user_text(user_text or "")

    bad: list[str] = []

    def flag(text: str) -> None:
        text = text.strip().rstrip(",")
        if text not in bad:
            bad.append(text)

    for m in RUPEE_RE.finditer(reply):
        value = _dec(m.group(1).rstrip(","), m.group(2))
        if not _matches(value, pools.rupees, rounding=True, allow_zero=True):
            flag(m.group(0))
    for m in RUPEE_WORD_RE.finditer(reply):
        value = _dec(m.group(1).rstrip(","), m.group(2))
        if not _matches(value, pools.rupees, rounding=True, allow_zero=True):
            flag(m.group(0))
    for m in PCT_RE.finditer(reply):
        if not _matches(Decimal(m.group(1)), pools.pct, rounding=True):
            flag(m.group(0))
    typed_digits = re.sub(r"\D", "", user_text or "")
    for m in PHONE_RE.finditer(reply):
        found = m.group(0).strip()
        digits = re.sub(r"\D", "", found)
        if len(digits) < 7 or ISO_DATE_RE.fullmatch(found) or digits in typed_digits:
            continue
        flag(f"phone number {found}")
    for m in DAYS_RE.finditer(reply):
        if not _matches(Decimal(m.group(1)), pools.days, rounding=False):
            flag(m.group(0))
    return bad


def records_text(summary: dict) -> str:
    """Code-rendered fallback built only from database figures."""
    if summary.get("budget_paise") is None:
        lines = [f"You haven't set a budget yet. Spent so far this period: {summary['spent']}."]
    else:
        lines = [f"Spent {summary['spent']} of your {summary['budget']} budget "
                 f"({summary['used_pct']}%); {summary['remaining']} left with "
                 f"{summary['days_left']} days to go."]
    lines += summary.get("warnings", [])
    return " ".join(lines)


__all__ = ["find_ungrounded", "records_text", "format_inr"]
