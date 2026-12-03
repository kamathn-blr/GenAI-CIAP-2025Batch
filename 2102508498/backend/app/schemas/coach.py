from datetime import datetime
from typing import Any, Dict, List

from pydantic import AliasChoices, BaseModel, Field, field_validator


class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=120)


class ConversationUpdate(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)

    @field_validator("title")
    @classmethod
    def normalize_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Conversation title cannot be empty.")
        return cleaned


class CoachMessageCreate(BaseModel):
    content: str = Field(
        ...,
        validation_alias=AliasChoices("content", "message"),
        min_length=1,
        max_length=2000,
    )
    timezone: str | None = None

    @field_validator("content")
    @classmethod
    def validate_content_not_blank(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Message content cannot be empty.")
        return cleaned


class CoachMessageOut(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ConversationOut(BaseModel):
    id: str
    title: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0
    preview: str = ""

    model_config = {"from_attributes": True}


class ConversationDetailOut(ConversationOut):
    messages: List[CoachMessageOut] = Field(default_factory=list)


class ConversationMessageExchangeOut(BaseModel):
    conversation: ConversationOut
    user_message: CoachMessageOut
    assistant_message: CoachMessageOut
    profile_updated: Dict[str, Any] = Field(default_factory=dict)
