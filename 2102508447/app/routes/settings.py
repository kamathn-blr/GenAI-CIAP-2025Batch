from __future__ import annotations

import json
from datetime import timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Form, HTTPException, Request
from fastapi.responses import Response, RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User, UserSession
from app.routes.auth import _ip
from app.security import (MAX_PASSWORD, check_login_rate, clear_failed_logins, clear_session, current_session,
                          current_user, end_all_sessions, end_other_sessions, hash_password,
                          record_failed_login, verify_password)
from app.services import account, apikeys, webhooks, whatsapp
from app.services.profile import get_profile
from app.services.sample import sample_state
from app.templating import templates

router = APIRouter()


def _device(agent: str | None) -> str:
    """'Chrome on Mac' from a user-agent string; deliberately rough."""
    a = (agent or "").lower()
    browser = next((n for k, n in (("edg/", "Edge"), ("chrome/", "Chrome"), ("firefox/", "Firefox"),
                                   ("safari/", "Safari")) if k in a), "Browser")
    system = next((n for k, n in (("iphone", "iPhone"), ("android", "Android"), ("mac os", "Mac"),
                                  ("windows", "Windows"), ("linux", "Linux")) if k in a), "unknown device")
    return f"{browser} on {system}"


def _page(request, user, db, *, error=None, pw_error=None, notice=None, status_code=200,
          key_error=None, new_key=None, hook_error=None, wa_code=None):
    here = current_session(request, db)
    rows = db.scalars(select(UserSession).where(UserSession.user_id == user.id)
                      .order_by(UserSession.last_seen_at.desc())).all()
    profile = get_profile(db, user.id)
    zone = ZoneInfo(profile.timezone if profile else "Asia/Kolkata")

    def local(dt):      # sessions are stored as naive UTC; show the person's own clock
        return dt.replace(tzinfo=timezone.utc).astimezone(zone)

    devices = [{"device": _device(r.user_agent), "created": local(r.created_at), "seen": local(r.last_seen_at),
                "current": here is not None and r.id == here.id} for r in rows]
    return templates.TemplateResponse(request, "settings.html", {
        "user": user, "active": "settings", "error": error, "pw_error": pw_error, "notice": notice,
        "devices": devices, "sample_state": sample_state(db, user.id), "api_keys": apikeys.list_keys(db, user.id),
        "key_error": key_error, "new_key": new_key, "hook_error": hook_error,
        "hooks": [{"h": h, "secret": webhooks.secret_for(h)} for h in webhooks.list_webhooks(db, user.id)],
        "deliveries": webhooks.recent_deliveries(db, user.id), "event_names": webhooks.EVENTS,
        "wa": {"enabled": whatsapp.enabled(), "linked": whatsapp.is_linked(db, user.id), "code": wa_code,
               "number": whatsapp.public_number()}},
        status_code=status_code)


@router.get("/settings")
def settings_page(request: Request, changed: int = 0, user: User = Depends(current_user),
                  db: Session = Depends(get_db)):
    return _page(request, user, db, notice="Password changed. Your other devices were signed out." if changed else None)


@router.post("/settings/password")
def change_password(request: Request, current: str = Form(""), new: str = Form(""), confirm: str = Form(""),
                    user: User = Depends(current_user), db: Session = Depends(get_db)):
    def bad(msg: str):
        return _page(request, user, db, pw_error=msg, status_code=400)

    if len(new) > MAX_PASSWORD or len(current) > MAX_PASSWORD:
        return bad(f"That password is too long (the limit is {MAX_PASSWORD} characters).")
    ip = _ip(request)
    check_login_rate(db, user.email, ip)                # 429 after repeated wrong current passwords
    if not verify_password(current, user.password_hash):
        record_failed_login(db, user.email, ip)
        return bad("That isn't your current password.")
    if len(new) < 8:
        return bad("Your new password needs at least 8 characters.")
    if new != confirm:
        return bad("The two new passwords don't match.")
    if new == current:
        return bad("Choose a password different from your current one.")
    user.password_hash = hash_password(new)
    db.commit()
    clear_failed_logins(db, user.email, ip)
    end_other_sessions(request, db, user.id)           # a changed password signs out every other device
    return RedirectResponse("/settings?changed=1", status_code=303)


@router.post("/settings/sessions/revoke-others")
def revoke_others(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    end_other_sessions(request, db, user.id)
    return RedirectResponse("/settings", status_code=303)


@router.post("/settings/sessions/revoke-all")
def revoke_all(user: User = Depends(current_user), db: Session = Depends(get_db)):
    end_all_sessions(db, user.id)
    response = RedirectResponse("/login", status_code=303)
    clear_session(response)
    return response


@router.post("/settings/api-keys")
def create_api_key(request: Request, name: str = Form(""), user: User = Depends(current_user),
                   db: Session = Depends(get_db)):
    try:
        _, raw = apikeys.create_key(db, user.id, name)
    except ValueError as e:
        return _page(request, user, db, key_error=str(e), status_code=400)
    return _page(request, user, db, new_key=raw)


@router.post("/settings/api-keys/{key_id}/revoke")
def revoke_api_key(key_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    apikeys.revoke_key(db, user.id, key_id)
    return RedirectResponse("/settings#developers", status_code=303)


@router.post("/settings/webhooks")
def create_webhook(request: Request, url: str = Form(""), events: list[str] = Form(default=[]),
                   user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        webhooks.create_webhook(db, user.id, url, ",".join(events) or "*")
    except ValueError as e:
        return _page(request, user, db, hook_error=str(e), status_code=400)
    return RedirectResponse("/settings#webhooks", status_code=303)


@router.post("/settings/webhooks/{hook_id}/{action}")
def webhook_action(hook_id: int, action: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if action == "delete":
        webhooks.delete_webhook(db, user.id, hook_id)
    elif action == "test":
        webhooks.send_test(db, user.id, hook_id)
    elif action == "rotate":
        webhooks.rotate_secret(db, user.id, hook_id)
    else:
        raise HTTPException(404)
    return RedirectResponse("/settings#webhooks", status_code=303)


@router.post("/settings/webhook-deliveries/{delivery_id}/resend")
def resend_delivery(delivery_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    webhooks.resend(db, user.id, delivery_id)
    return RedirectResponse("/settings#webhooks", status_code=303)


@router.post("/settings/whatsapp/code")
def whatsapp_code(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not whatsapp.enabled():
        raise HTTPException(404)
    return _page(request, user, db, wa_code=whatsapp.create_link_code(db, user.id))


@router.post("/settings/whatsapp/unlink")
def whatsapp_unlink(user: User = Depends(current_user), db: Session = Depends(get_db)):
    whatsapp.unlink_user(db, user.id)
    return RedirectResponse("/settings#whatsapp", status_code=303)


@router.get("/settings/export")
def export(user: User = Depends(current_user), db: Session = Depends(get_db)):
    body = json.dumps(account.export_user_data(db, user.id), indent=2, default=str)
    return Response(body, media_type="application/json",
                    headers={"Content-Disposition": "attachment; filename=my-expense-data.json"})


@router.get("/settings/export.csv")
def export_csv(user: User = Depends(current_user), db: Session = Depends(get_db)):
    from app.csvexport import expenses_to_csv
    from app.services import expenses as expense_svc
    rows = expense_svc.list_expenses(db, user.id, limit=100_000)
    return Response(expenses_to_csv(list(reversed(rows))), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="my-expenses.csv"'})


@router.post("/settings/delete")
def delete(request: Request, confirm: str = Form(""), user: User = Depends(current_user),
           db: Session = Depends(get_db)):
    if confirm != "DELETE":
        return templates.TemplateResponse(
            request, "settings.html",
            {"user": user, "active": "settings", "error": "Type DELETE to confirm.", "pw_error": None,
             "notice": None, "devices": [], "sample_state": "real"},
            status_code=400)
    account.delete_user_data(db, user.id)
    response = RedirectResponse("/signup", status_code=303)
    clear_session(response)
    return response
