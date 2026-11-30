"""Budget periods. A period is labelled by the calendar month containing its start."""
from __future__ import annotations

import calendar
from datetime import date


def _clamped_start(year: int, month: int, start_day: int) -> date:
    last = calendar.monthrange(year, month)[1]
    return date(year, month, min(start_day, last))


def _next(year: int, month: int) -> tuple[int, int]:
    return (year + 1, 1) if month == 12 else (year, month + 1)


def _prev(year: int, month: int) -> tuple[int, int]:
    return (year - 1, 12) if month == 1 else (year, month - 1)


_MONTH_RE = __import__("re").compile(r"(\d{4})-(0[1-9]|1[0-2])")


def is_valid_month(value: str) -> bool:
    """True for 'YYYY-MM' with a sane year; guards every user-supplied period."""
    m = _MONTH_RE.fullmatch(value or "")
    return bool(m) and 2000 <= int(m.group(1)) <= 2100


def month_range(month: str, month_start_day: int) -> tuple[date, date]:
    """Return (start inclusive, end exclusive) for a 'YYYY-MM' period."""
    year, mon = (int(p) for p in month.split("-"))
    start = _clamped_start(year, mon, month_start_day)
    ny, nm = _next(year, mon)
    return start, _clamped_start(ny, nm, month_start_day)


def month_for(d: date, month_start_day: int) -> str:
    """Return the 'YYYY-MM' label of the period containing date d."""
    if d >= _clamped_start(d.year, d.month, month_start_day):
        year, mon = d.year, d.month
    else:
        year, mon = _prev(d.year, d.month)
    return f"{year:04d}-{mon:02d}"


def today_for(tz: str = "Asia/Kolkata") -> date:
    """Today's date in the user's timezone (default IST)."""
    from datetime import datetime
    from zoneinfo import ZoneInfo

    return datetime.now(ZoneInfo(tz)).date()


_MONTHS = ("January", "February", "March", "April", "May", "June", "July", "August", "September",
           "October", "November", "December")
_DAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


def period_label(month: str, month_start_day: int = 1) -> str:
    """'2026-11' -> 'November 2026'; with a mid-month start -> '15 Nov – 14 Dec 2026'."""
    if not is_valid_month(month):
        return month or ""
    year, mon = (int(p) for p in month.split("-"))
    if month_start_day <= 1:
        return f"{_MONTHS[mon - 1]} {year}"
    from datetime import timedelta
    start, end = month_range(month, month_start_day)
    last = end - timedelta(days=1)
    first_txt = f"{start.day} {_MONTHS[start.month - 1][:3]}" + (f" {start.year}" if start.year != last.year else "")
    return f"{first_txt} – {last.day} {_MONTHS[last.month - 1][:3]} {last.year}"


def day_label(d: date) -> str:
    """'Sat 7 Nov' for tooltips."""
    return f"{_DAYS[d.weekday()]} {d.day} {_MONTHS[d.month - 1][:3]}"


def recent_periods(today: date, month_start_day: int = 1, count: int = 12) -> list[tuple[str, str]]:
    """The current period and the ones before it, newest first, as (value, readable name)."""
    month = month_for(today, month_start_day)
    out = []
    for _ in range(count):
        out.append((month, period_label(month, month_start_day)))
        year, mon = (int(p) for p in month.split("-"))
        year, mon = _prev(year, mon)
        month = f"{year:04d}-{mon:02d}"
    return out
