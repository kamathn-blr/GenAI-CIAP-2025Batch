from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_llm
from app.services import whatsapp

router = APIRouter()
MAX_BODY = 1_000_000


@router.get("/whatsapp/webhook")
def handshake(request: Request):
    if not whatsapp.enabled():
        raise HTTPException(404)
    q = request.query_params
    challenge = whatsapp.verify_handshake(q.get("hub.mode"), q.get("hub.verify_token"), q.get("hub.challenge"))
    if challenge is None:
        raise HTTPException(403, "Verification failed")
    return PlainTextResponse(challenge)


@router.post("/whatsapp/webhook")
async def receive(request: Request, db: Session = Depends(get_db), llm=Depends(get_llm)):
    if not whatsapp.enabled():
        raise HTTPException(404)
    raw = await request.body()
    if len(raw) > MAX_BODY or not whatsapp.verify_signature(raw, request.headers.get("x-hub-signature-256")):
        raise HTTPException(403, "Bad signature")
    try:
        body = json.loads(raw)
    except ValueError:
        raise HTTPException(400, "Bad JSON")
    if isinstance(body, dict):
        whatsapp.handle_payload(db, body, llm)
    return {"status": "ok"}
