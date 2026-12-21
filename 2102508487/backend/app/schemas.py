from typing import Any
from pydantic import BaseModel, Field


class RegisterInput(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=10, max_length=128)


class LoginInput(BaseModel):
    email: str = Field(min_length=5, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=1, max_length=128)


class TokenOutput(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict[str, Any]


class ChatInput(BaseModel):
    question: str = Field(min_length=3, max_length=2000)


class DocumentUpdate(BaseModel):
    content: str = Field(max_length=200_000)


class GenerateInput(BaseModel):
    document_type: str | None = None


class GitHubInput(BaseModel):
    url: str = Field(min_length=12, max_length=400)
    name: str | None = Field(default=None, max_length=120)


class ChunkUploadInit(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    total_size: int = Field(gt=0)
    total_chunks: int = Field(gt=0, le=64)
