from __future__ import annotations

import hashlib
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

PROMPT_DIR = Path(__file__).parent / "prompts"


@dataclass(frozen=True)
class Prompt:
    name: str
    text: str
    version: str  # first 8 hex chars of the content hash


@lru_cache
def load_prompt(name: str) -> Prompt:
    text = (PROMPT_DIR / f"{name}.md").read_text(encoding="utf-8")
    return Prompt(name, text, hashlib.sha256(text.encode("utf-8")).hexdigest()[:8])


@lru_cache
def load_system_prompt() -> Prompt:
    """Core coach prompt + guardrails, versioned together."""
    text = "\n\n".join(load_prompt(n).text for n in ("core", "recovery", "guardrails"))
    return Prompt("system", text, hashlib.sha256(text.encode("utf-8")).hexdigest()[:8])
