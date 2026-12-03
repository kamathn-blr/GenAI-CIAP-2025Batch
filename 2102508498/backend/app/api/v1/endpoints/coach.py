import re
from datetime import UTC, datetime, timedelta
from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import get_current_user_id
from app.models.conversation import CoachMessage, Conversation
from app.models.user import User
from app.schemas.coach import (
    CoachMessageCreate,
    CoachMessageOut,
    ConversationCreate,
    ConversationDetailOut,
    ConversationMessageExchangeOut,
    ConversationOut,
    ConversationUpdate,
)
from app.services.chat_service import ChatService
from app.services.coach_service import coach_reply_with_meta, get_conversation_history

router = APIRouter()
_chat_fallback = ChatService()


def _generate_conversation_title(first_message: str, max_len: int = 60) -> str:
    cleaned = re.sub(r"\s+", " ", first_message or "").strip()
    if not cleaned:
        return "New chat"
    if len(cleaned) <= max_len:
        return cleaned
    sliced = cleaned[:max_len]
    if " " in sliced[15:]:
        sliced = sliced.rsplit(" ", 1)[0]
    sliced = sliced.rstrip(" ,;:-")
    return sliced or cleaned[:max_len]


def _format_preview(text: str, max_len: int = 80) -> str:
    cleaned = re.sub(r"\s+", " ", text or "").strip()
    if len(cleaned) <= max_len:
        return cleaned
    return f"{cleaned[: max_len - 3].rstrip()}..."


def _get_owned_conversation(db: Session, conversation_id: str, user_id: str) -> Conversation:
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == user_id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    return conv


def _build_conversation_out(conv: Conversation, messages: List[CoachMessage]) -> ConversationOut:
    preview = _format_preview(messages[-1].content) if messages else ""
    return ConversationOut(
        id=conv.id,
        title=conv.title,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        message_count=len(messages),
        preview=preview,
    )


@router.get("/conversations", response_model=List[ConversationOut])
def list_conversations(
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    conversations = (
        db.query(Conversation)
        .filter(Conversation.user_id == user_id)
        .order_by(Conversation.updated_at.desc(), Conversation.created_at.desc())
        .all()
    )
    if not conversations:
        return []

    conv_ids = [c.id for c in conversations]
    all_messages = (
        db.query(CoachMessage)
        .filter(CoachMessage.conversation_id.in_(conv_ids), CoachMessage.user_id == user_id)
        .order_by(CoachMessage.created_at.asc(), CoachMessage.id.asc())
        .all()
    )
    grouped: Dict[str, List[CoachMessage]] = {cid: [] for cid in conv_ids}
    for m in all_messages:
        grouped.setdefault(m.conversation_id, []).append(m)

    return [_build_conversation_out(conv, grouped.get(conv.id, [])) for conv in conversations]


@router.post("/conversations", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate | None = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    now = datetime.now(UTC)
    title = payload.title.strip() if payload and payload.title and payload.title.strip() else "New chat"
    conv = Conversation(
        user_id=user_id,
        title=title[:120],
        created_at=now,
        updated_at=now,
    )
    db.add(conv)
    db.flush()
    db.refresh(conv)
    return ConversationOut(
        id=conv.id,
        title=conv.title,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        message_count=0,
        preview="",
    )


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailOut)
def get_conversation(
    conversation_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    conv = _get_owned_conversation(db, conversation_id, user_id)
    messages = (
        db.query(CoachMessage)
        .filter(CoachMessage.conversation_id == conv.id, CoachMessage.user_id == user_id)
        .order_by(CoachMessage.created_at.asc(), CoachMessage.id.asc())
        .all()
    )
    preview = _format_preview(messages[-1].content) if messages else ""
    return ConversationDetailOut(
        id=conv.id,
        title=conv.title,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        message_count=len(messages),
        preview=preview,
        messages=[CoachMessageOut.model_validate(m) for m in messages],
    )


@router.patch("/conversations/{conversation_id}", response_model=ConversationOut)
def update_conversation(
    conversation_id: str,
    payload: ConversationUpdate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    conv = _get_owned_conversation(db, conversation_id, user_id)
    conv.title = payload.title
    conv.updated_at = datetime.now(UTC)
    db.flush()

    messages = (
        db.query(CoachMessage)
        .filter(CoachMessage.conversation_id == conv.id, CoachMessage.user_id == user_id)
        .order_by(CoachMessage.created_at.asc(), CoachMessage.id.asc())
        .all()
    )
    return _build_conversation_out(conv, messages)


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    conv = _get_owned_conversation(db, conversation_id, user_id)
    db.delete(conv)
    db.flush()
    return {"status": "deleted", "id": conversation_id}


@router.post("/conversations/{conversation_id}/messages", response_model=ConversationMessageExchangeOut)
@limiter.limit("30/minute")
def send_conversation_message(
    request: Request,
    conversation_id: str,
    payload: CoachMessageCreate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    conv = _get_owned_conversation(db, conversation_id, user_id)
    user = db.query(User).filter(User.user_id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    # Load prior conversation history before inserting this turn
    history = get_conversation_history(db, user_id=user.user_id, conversation_id=conv.id, limit=20)
    prior_count = (
        db.query(CoachMessage)
        .filter(CoachMessage.conversation_id == conv.id, CoachMessage.user_id == user.user_id)
        .count()
    )

    reply_text, profile_updated = coach_reply_with_meta(
        db=db,
        user=user,
        question=payload.content,
        conversation_id=conv.id,
        history=history,
    )
    if reply_text is None:
        reply_text = _chat_fallback.generate_ai_conversational_reply(payload.content, user)

    now = datetime.now(UTC)
    user_msg = CoachMessage(
        conversation_id=conv.id,
        user_id=user.user_id,
        role="user",
        content=payload.content,
        created_at=now,
    )
    assistant_msg = CoachMessage(
        conversation_id=conv.id,
        user_id=user.user_id,
        role="assistant",
        content=reply_text,
        created_at=now + timedelta(milliseconds=1),
    )
    db.add(user_msg)
    db.add(assistant_msg)

    if conv.title == "New chat":
        conv.title = _generate_conversation_title(payload.content)
    conv.updated_at = assistant_msg.created_at

    db.flush()
    db.refresh(user_msg)
    db.refresh(assistant_msg)
    db.refresh(conv)

    conv_out = ConversationOut(
        id=conv.id,
        title=conv.title,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        message_count=prior_count + 2,
        preview=_format_preview(assistant_msg.content),
    )
    return ConversationMessageExchangeOut(
        conversation=conv_out,
        user_message=CoachMessageOut.model_validate(user_msg),
        assistant_message=CoachMessageOut.model_validate(assistant_msg),
        profile_updated=profile_updated,
    )
