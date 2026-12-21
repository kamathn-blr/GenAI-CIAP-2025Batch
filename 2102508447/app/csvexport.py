"""Spreadsheet-safe CSV of expenses."""
from __future__ import annotations

import csv
import io
from decimal import Decimal

COLUMNS = ["date", "amount_rupees", "category", "kind", "merchant", "note", "reason", "source"]
_DANGEROUS_START = ("=", "+", "-", "@", "\t", "\r")


def safe_cell(value) -> str:
    """Stop a cell from being run as a formula when the file is opened in Excel or Sheets."""
    text = "" if value is None else str(value)
    return "'" + text if text.startswith(_DANGEROUS_START) else text


def expenses_to_csv(rows) -> bytes:
    out = io.StringIO(newline="")
    writer = csv.writer(out, lineterminator="\r\n")
    writer.writerow(COLUMNS)
    for e in rows:
        writer.writerow([e.spent_on.isoformat(), f"{Decimal(e.amount_paise) / 100:.2f}", e.category, e.kind,
                         safe_cell(e.merchant), safe_cell(e.note), safe_cell(e.kind_reason), e.source])
    return b"\xef\xbb\xbf" + out.getvalue().encode("utf-8")      # BOM so Excel reads UTF-8 correctly
