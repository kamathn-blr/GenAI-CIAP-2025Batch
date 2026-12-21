from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Form, HTTPException, Request
from fastapi.responses import RedirectResponse, Response
from sqlalchemy.orm import Session

from app.categories import CATEGORIES, KINDS
from app.csvexport import expenses_to_csv
from app.db import get_db
from app.models import User
from app.periods import is_valid_month, period_label, recent_periods, today_for
from app.money import to_paise
from app.security import current_user
from app.services import expenses as svc
from app.services.profile import current_month, get_profile
from app.templating import templates

router = APIRouter()


def _page(request, user, db, *, month, category, kind, q, error=None, status_code=200):
    if month and month != "all" and not is_valid_month(month):
        raise HTTPException(400, "Period must look like 2026-11, or 'all'.")
    cur = current_month(db, user.id)
    month_filter = None if month == "all" else (month or cur)
    rows = svc.list_expenses(db, user.id, month=month_filter, category=category or None,
                             kind=kind or None, search=q or None, limit=300)
    profile = get_profile(db, user.id)
    start_day = profile.month_start_day if profile else 1
    periods = recent_periods(today_for(profile.timezone if profile else "Asia/Kolkata"), start_day)
    if month_filter and month_filter not in [v for v, _ in periods]:
        periods.append((month_filter, period_label(month_filter, start_day)))
    return templates.TemplateResponse(request, "history.html", {
        "periods": periods,
        "user": user, "active": "history", "rows": rows, "categories": CATEGORIES,
        "kinds": KINDS, "month": month_filter or "all", "category": category or "",
        "kind": kind or "", "q": q or "", "error": error, "today": date.today().isoformat(),
    }, status_code=status_code)


@router.get("/history")
def history(request: Request, month: str = "", category: str = "", kind: str = "", q: str = "",
            user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _page(request, user, db, month=month, category=category, kind=kind, q=q)


@router.get("/history/export.csv")
def export_csv(month: str = "", category: str = "", kind: str = "", q: str = "",
               user: User = Depends(current_user), db: Session = Depends(get_db)):
    if month and month != "all" and not is_valid_month(month):
        raise HTTPException(400, "Period must look like 2026-11, or 'all'.")
    month_filter = None if month == "all" else (month or current_month(db, user.id))
    rows = svc.list_expenses(db, user.id, month=month_filter, category=category or None,
                             kind=kind or None, search=q or None, limit=50_000)
    return Response(expenses_to_csv(list(reversed(rows))), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="expenses-{month_filter or "all"}.csv"'})


@router.post("/history/add")
def add(request: Request, amount: str = Form(...), category: str = Form(...),
        kind: str = Form(...), spent_on: str = Form(...), merchant: str = Form(""),
        note: str = Form(""), user: User = Depends(current_user),
        db: Session = Depends(get_db)):
    try:
        svc.add_expense(db, user.id, amount_paise=to_paise(amount), category=category,
                        kind=kind, spent_on=date.fromisoformat(spent_on),
                        merchant=merchant or None, note=note or None, source="manual")
    except ValueError as exc:
        return _page(request, user, db, month="all", category="", kind="", q="",
                     error=str(exc), status_code=400)
    return RedirectResponse("/history", status_code=303)


@router.post("/history/{expense_id}/update")
def update(expense_id: int, category: str = Form(...), kind: str = Form(...),
           user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        svc.update_expense(db, user.id, expense_id, category=category, kind=kind)
    except LookupError:
        raise HTTPException(404, "Expense not found")
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    return RedirectResponse("/history", status_code=303)


@router.post("/history/{expense_id}/delete")
def delete(expense_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        svc.delete_expense(db, user.id, expense_id)
    except LookupError:
        raise HTTPException(404, "Expense not found")
    return RedirectResponse("/history", status_code=303)
