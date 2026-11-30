from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Request
from starlette.datastructures import UploadFile
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.categories import CATEGORIES, KINDS
from app.db import get_db
from app.deps import get_llm
from app.models import User
from app.security import current_user
from app.services.importer import (MAX_BYTES, MAX_ROWS, PreviewRow, StatementError,
                                   build_preview, commit_import, parse_statement)
from app.templating import templates

router = APIRouter()
FIELDS = ("date", "description", "amount", "debit", "credit", "type")


def _upload_page(request, user, *, error=None, result=None, status_code=200):
    return templates.TemplateResponse(request, "import.html", {
        "user": user, "active": "import", "stage": "upload", "error": error, "result": result,
        "max_mb": MAX_BYTES // 1_000_000, "max_rows": MAX_ROWS}, status_code=status_code)


@router.get("/import")
def import_page(request: Request, saved: int = -1, dup: int = 0, rej: int = 0,
                user: User = Depends(current_user)):
    result = {"saved": saved, "dup": dup, "rej": rej} if saved >= 0 else None
    return _upload_page(request, user, result=result)


@router.post("/import/preview")
async def preview(request: Request, user: User = Depends(current_user),
                  db: Session = Depends(get_db), llm=Depends(get_llm)):
    form = await request.form()
    upload = form.get("file")
    try:
        if isinstance(upload, UploadFile) and upload.filename:
            data = await upload.read(MAX_BYTES + 1)
        elif form.get("csv_text"):
            data = str(form["csv_text"]).encode("utf-8")
        else:
            raise StatementError("Choose a CSV file to upload.")
        parsed = parse_statement(data)
        mapping = ({f: (str(form.get(f"map_{f}")) if form.get(f"map_{f}") else None) for f in FIELDS}
                   if form.get("csv_text") and not upload_present(upload) else dict(parsed.suggested_mapping))
        direction = str(form.get("map_direction") or "auto")
        mapping["direction"] = direction if direction in ("auto", "positive_is_spend", "negative_is_spend") else "auto"
        rows = build_preview(db, user.id, llm, parsed, mapping)
    except StatementError as exc:
        return _upload_page(request, user, error=str(exc), status_code=400)
    saveable = [r for r in rows if r.error is None and not r.is_duplicate]
    summary = {"save": len(saveable), "total": sum(r.amount_paise for r in saveable),
               "duplicates": sum(1 for r in rows if r.error is None and r.is_duplicate),
               "errors": sum(1 for r in rows if r.error is not None)}
    return templates.TemplateResponse(request, "import.html", {
        "summary": summary,
        "user": user, "active": "import", "stage": "preview", "rows": rows, "columns": parsed.columns,
        "mapping": mapping, "csv_text": parsed.csv_text, "categories": CATEGORIES, "kinds": KINDS,
        "fields": FIELDS, "error": None})


def upload_present(upload) -> bool:
    return isinstance(upload, UploadFile) and bool(upload.filename)


@router.post("/import/commit")
async def commit(request: Request, user: User = Depends(current_user),
                 db: Session = Depends(get_db)):
    form = await request.form()
    lists = {k: form.getlist(k) for k in ("row_date", "row_desc", "row_amount", "row_category",
                                          "row_kind", "row_reason", "row_dup", "row_err")}
    n = len(lists["row_date"])
    if n > MAX_ROWS or any(len(v) != n for k, v in lists.items() if k not in ("row_dup", "row_err", "row_reason")) \
            or any(len(lists[k]) not in (0, n) for k in ("row_dup", "row_err", "row_reason")):
        return _upload_page(request, user, error="That submission was malformed. Please upload again.",
                            status_code=400)
    include = set()
    for v in form.getlist("include"):
        if v.isdigit() and int(v) < n:
            include.add(int(v))
    rows: list[PreviewRow] = []
    rejected_up_front = 0
    for i in range(n):
        if i not in include:
            continue
        try:
            d = date.fromisoformat(lists["row_date"][i])
            amount = int(lists["row_amount"][i])
        except ValueError:
            rejected_up_front += 1
            continue
        rows.append(PreviewRow(
            date=d, description=lists["row_desc"][i], amount_paise=amount,
            category=lists["row_category"][i], kind=lists["row_kind"][i],
            reason=(lists["row_reason"][i] if lists["row_reason"] else ""),
            is_duplicate=False, error=None))
    res = commit_import(db, user.id, rows)
    return RedirectResponse(
        f"/import?saved={res.saved}&dup={res.skipped_duplicates}&rej={res.rejected + rejected_up_front}",
        status_code=303)
