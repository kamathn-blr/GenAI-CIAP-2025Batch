"""Money helpers. All amounts are integer paise; never floats."""
from __future__ import annotations

import re
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

MAX_PAISE = 1_00_00_000 * 100  # ₹1 crore

_MULTIPLIERS = {"k": 1_000, "thousand": 1_000, "lakh": 1_00_000, "lakhs": 1_00_000,
                "l": 1_00_000, "lac": 1_00_000, "lacs": 1_00_000,
                "crore": 1_00_00_000, "crores": 1_00_00_000, "cr": 1_00_00_000}

_AMOUNT_RE = re.compile(
    r"""(?P<sign>-)?\s*
        (?P<cur>₹|rs\.?|inr)?\s*
        (?P<num>\d[\d,]*(?:\.\d+)?)\s*
        (?P<mult>crores?|cr|lakhs?|lacs?|lac|thousand|k|l)?(?![a-z])""",
    re.IGNORECASE | re.VERBOSE,
)


def to_paise(value: str | int | float | Decimal) -> int:
    """Convert a rupee amount to integer paise (half-up)."""
    if isinstance(value, float):
        value = repr(value)
    text = str(value).replace(",", "").strip()
    if len(text) > 30:
        raise ValueError("amount is too long")
    try:
        rupees = Decimal(text)
    except InvalidOperation as exc:
        raise ValueError(f"not an amount: {value!r}") from exc
    if not rupees.is_finite():
        raise ValueError(f"not an amount: {value!r}")
    if abs(rupees) * 100 > MAX_PAISE:
        raise ValueError("amount is above the ₹1 crore limit")
    return int((rupees * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _group_indian(n: int) -> str:
    s = str(n)
    if len(s) <= 3:
        return s
    head, tail = s[:-3], s[-3:]
    parts = []
    while len(head) > 2:
        parts.insert(0, head[-2:])
        head = head[:-2]
    if head:
        parts.insert(0, head)
    return ",".join(parts + [tail])


def format_inr(paise: int) -> str:
    """Format paise as ₹ with Indian digit grouping, e.g. ₹1,50,000."""
    sign = "-" if paise < 0 else ""
    paise = abs(paise)
    rupees, rem = divmod(paise, 100)
    text = _group_indian(rupees)
    if rem:
        text += f".{rem:02d}"
    return f"{sign}₹{text}"


def parse_amount_text(text: str) -> int | None:
    """Find the first amount in free text and return paise.

    Returns None if no number is present. Raises ValueError for zero,
    negative, or amounts above ₹1 crore.
    """
    matches = list(_AMOUNT_RE.finditer(text))
    if not matches:
        return None
    # Prefer a number explicitly marked with a currency; else the first number.
    chosen = next((m for m in matches if m.group("cur")), matches[0])
    num = Decimal(chosen.group("num").replace(",", ""))
    mult = chosen.group("mult")
    if mult:
        num *= _MULTIPLIERS[mult.lower()]
    paise = int((num * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    if chosen.group("sign"):
        raise ValueError("amount must be positive")
    if paise <= 0:
        raise ValueError("amount must be greater than zero")
    if paise > MAX_PAISE:
        raise ValueError("amount is above the ₹1 crore limit")
    return paise
