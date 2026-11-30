from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.db import get_db
from app.security import user_from_request
from app.services import webhooks
from app.templating import templates

router = APIRouter()


@router.get("/developers")
def developers(request: Request, db: Session = Depends(get_db)):
    user = user_from_request(request, db)
    base = str(request.base_url).rstrip("/")
    return templates.TemplateResponse(request, "developers.html", {
        "user": user, "active": "settings", "focus": user is None, "base": base, "events": webhooks.EVENTS})
