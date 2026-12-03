from datetime import UTC, datetime, timedelta
from typing import Dict

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.api.v1.endpoints.coach import _generate_conversation_title, _get_owned_conversation
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import get_current_user_id
from app.models.conversation import CoachMessage
from app.models.user import User
from app.schemas.chat import ChatRequest, ChatResponse
from app.services.chat_service import ChatService

router = APIRouter()
chat_service = ChatService()

# In-memory idempotency cache: key -> ChatResponse
IDEMPOTENCY_STORE: Dict[str, ChatResponse] = {}


@router.post("", response_model=ChatResponse)
@limiter.limit("30/minute")
def chat_endpoint(
    request: Request,
    chat_req: ChatRequest,
    x_idempotency_key: str | None = Header(None, alias="X-Idempotency-Key"),
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    if x_idempotency_key:
        cache_key = f"{user_id}:{x_idempotency_key}"
        if cache_key in IDEMPOTENCY_STORE:
            return IDEMPOTENCY_STORE[cache_key]

    user = db.query(User).filter(User.user_id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    conv = None
    if chat_req.conversation_id:
        conv = _get_owned_conversation(db, chat_req.conversation_id, user_id)

    response = chat_service.process_chat_message(
        db=db,
        user=user,
        message=chat_req.message,
        timezone=chat_req.timezone,
        conversation_id=conv.id if conv else None,
    )

    if conv is not None:
        now = datetime.now(UTC)
        user_msg = CoachMessage(
            conversation_id=conv.id,
            user_id=user_id,
            role="user",
            content=chat_req.message.strip(),
            created_at=now,
        )
        assistant_msg = CoachMessage(
            conversation_id=conv.id,
            user_id=user_id,
            role="assistant",
            content=response.reply,
            created_at=now + timedelta(milliseconds=1),
        )
        db.add(user_msg)
        db.add(assistant_msg)
        if conv.title == "New chat":
            conv.title = _generate_conversation_title(chat_req.message)
        conv.updated_at = assistant_msg.created_at
        db.flush()

    if x_idempotency_key:
        cache_key = f"{user_id}:{x_idempotency_key}"
        IDEMPOTENCY_STORE[cache_key] = response

    return response
