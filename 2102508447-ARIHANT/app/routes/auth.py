from __future__ import annotations

from fastapi import APIRouter, Depends, Form, Request
from fastapi.responses import RedirectResponse, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

import hmac

from app.config import get_settings
from app.db import get_db
from app.models import User
from app.disposable import is_disposable
from app.security import (MAX_PASSWORD, burn_verify, check_login_rate, clear_failed_logins, clear_session,
                          current_user, end_session, hash_password, new_session, record_failed_login,
                          set_session, user_from_request, verify_password)
from app.services import mailer, pwreset
from app.templating import templates

import re

router = APIRouter()
HOME = "/chat"
_EMAIL = re.compile(r"^[^\s@<>\",;:()\[\]\\]+@[^\s@<>\",;:()\[\]\\.]+(\.[^\s@<>\",;:()\[\]\\.]+)+$")


def home_for(db: Session, user: User) -> str:
    """Where a person lands: first-run setup until they have finished (or skipped) it, then chat."""
    from app.services.profile import get_profile
    profile = get_profile(db, user.id)
    return HOME if profile is not None and profile.onboarding_done else "/welcome"


def _ip(request: Request) -> str:
    """The caller's address. Behind Vercel the TCP peer is a proxy, so use the first hop it reports."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded and get_settings().production:
        return forwarded.split(",")[0].strip()[:64]
    return request.client.host if request.client else "unknown"


@router.get("/")
def root(request: Request, db: Session = Depends(get_db)):
    who = user_from_request(request, db)
    return RedirectResponse(home_for(db, who) if who else "/login", status_code=303)


@router.get("/session/ping")
def session_ping(request: Request, db: Session = Depends(get_db)):
    """Lets an open page notice that its session ended (logout elsewhere, account deleted)."""
    if user_from_request(request, db) is None:
        return Response(status_code=401)
    return Response(status_code=204)


@router.get("/me")
def me(user: User = Depends(current_user)) -> dict:
    return {"id": user.id, "email": user.email}


@router.get("/signup")
def signup_page(request: Request):
    return templates.TemplateResponse(request, "signup.html", {
        "user": None, "error": None, "needs_code": bool(get_settings().signup_code)})


@router.post("/signup")
def signup(request: Request, email: str = Form(...), password: str = Form(...),
           invite_code: str = Form(""), db: Session = Depends(get_db)):
    email = email.strip().lower()
    required = get_settings().signup_code
    error = None
    if required and not hmac.compare_digest(invite_code.encode(), required.encode()):
        error = "A valid invite code is required to sign up."
    elif len(email) > 254 or not _EMAIL.match(email):
        error = "Enter a valid email address."
    elif len(password) < 8:
        error = "Password must be at least 8 characters."
    elif len(password) > MAX_PASSWORD:
        error = f"That password is too long (the limit is {MAX_PASSWORD} characters)."
    elif is_disposable(email):
        error = "Please use a permanent email address, not a temporary one."
    elif db.scalar(select(User).where(User.email == email)):
        error = "An account with this email already exists."
    if error:
        return templates.TemplateResponse(
            request, "signup.html", {"user": None, "error": error, "needs_code": bool(required)},
            status_code=400)
    user = User(email=email, password_hash=hash_password(password))
    db.add(user)
    db.commit()
    response = RedirectResponse("/welcome", status_code=303)
    set_session(response, new_session(db, user.id, request))
    return response


@router.get("/login")
def login_page(request: Request, reset: int = 0):
    return templates.TemplateResponse(request, "login.html", {
        "user": None, "error": None, "notice": "Password changed. Log in with your new password." if reset else None})


@router.post("/login")
def login(request: Request, email: str = Form(...), password: str = Form(...),
          db: Session = Depends(get_db)):
    email = email.strip().lower()
    ip = _ip(request)
    check_login_rate(db, email, ip)  # raises 429 when locked
    user = db.scalar(select(User).where(User.email == email))
    if len(password) > MAX_PASSWORD:      # never spend hashing time on absurd input
        record_failed_login(db, email, ip)
        return templates.TemplateResponse(
            request, "login.html", {"user": None, "error": "Invalid email or password."}, status_code=401)
    if user is None:
        burn_verify()
    if user is None or not verify_password(password, user.password_hash):
        record_failed_login(db, email, ip)
        return templates.TemplateResponse(
            request, "login.html",
            {"user": None, "error": "Invalid email or password."}, status_code=401)
    clear_failed_logins(db, email, ip)
    response = RedirectResponse(home_for(db, user), status_code=303)
    set_session(response, new_session(db, user.id, request))
    return response


FORGOT_NOTICE = "If that email has an account, we've sent a 6-digit code to it. It works for 10 minutes."


@router.get("/forgot")
def forgot_page(request: Request):
    return templates.TemplateResponse(request, "forgot.html", {
        "user": None, "error": None, "sent": False, "email": "", "mail_ready": mailer.enabled()})


@router.post("/forgot")
def forgot(request: Request, email: str = Form(""), db: Session = Depends(get_db)):
    email = email.strip().lower()[:254]
    pwreset.request_reset(db, email)         # sends only for a real account; the page never says which
    return templates.TemplateResponse(request, "forgot.html", {
        "user": None, "error": None, "sent": True, "email": email, "mail_ready": mailer.enabled(),
        "notice": FORGOT_NOTICE})


@router.post("/forgot/verify")
def forgot_verify(request: Request, email: str = Form(""), code: str = Form(""), new: str = Form(""),
                  confirm: str = Form(""), db: Session = Depends(get_db)):
    email = email.strip().lower()[:254]
    ip = _ip(request)
    key = "reset:" + email                   # its own counter, so guessing codes can't lock someone out of logging in
    check_login_rate(db, key, ip)             # 5 wrong codes from one address, then 15 minutes
    try:
        pwreset.confirm_reset(db, email, code, new, confirm)
    except pwreset.ResetError as e:
        if "code" in str(e):
            record_failed_login(db, key, ip)
        return templates.TemplateResponse(request, "forgot.html", {
            "user": None, "error": str(e), "sent": True, "email": email, "mail_ready": mailer.enabled(),
            "notice": None}, status_code=400)
    clear_failed_logins(db, key, ip)
    return RedirectResponse("/login?reset=1", status_code=303)


@router.post("/logout")
def logout(request: Request, db: Session = Depends(get_db)):
    end_session(request, db)          # the token dies on the server, so a copied cookie is useless
    response = RedirectResponse("/login", status_code=303)
    clear_session(response)
    return response
