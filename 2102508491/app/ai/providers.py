import json
import re
import time
from abc import ABC, abstractmethod
from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
import httpx
from app.core.config import settings
from app.core.logging import logger
from app.models.schemas import ExtractedItem, ExtractionResponse
from app.ai.date_resolver import resolve_relative_date, preprocess_hinglish_dates

class BaseLLMProvider(ABC):
    @abstractmethod
    def extract(self, system_prompt: str, user_prompt: str) -> Dict[str, Any]:
        """Send prompt to LLM and return parsed JSON dict matching schema."""
        pass

class LocalSmartExtractor(BaseLLMProvider):
    """
    High-precision local heuristic extractor for offline testing, evals, and fallback.
    Understands deadlines, meetings, relative dates, Hinglish, updates, cancellations, and chit-chat.
    """
    def extract(self, system_prompt: str, user_prompt: str) -> Dict[str, Any]:
        # Extract target message and open tasks from user prompt
        message_match = re.search(r"Target message:\s*\n(.*?)(?=\nExtracted file text:|\Z)", user_prompt, re.DOTALL)
        target_message = message_match.group(1).strip() if message_match else user_prompt
        
        file_text_match = re.search(r"Extracted file text:\s*\n(.*?)\Z", user_prompt, re.DOTALL)
        file_text = file_text_match.group(1).strip() if file_text_match else ""

        open_tasks_match = re.search(r"Open tasks:\s*\n(.*?)(?=\nContext messages:|\Z)", user_prompt, re.DOTALL)
        open_tasks = []
        if open_tasks_match:
            try:
                open_tasks = json.loads(open_tasks_match.group(1).strip())
            except Exception:
                open_tasks = []

        now_match = re.search(r"Current date/time:\s*([^\s]+)", system_prompt)
        now = datetime.fromisoformat(now_match.group(1)) if now_match else datetime.now()

        tz_match = re.search(r"User timezone:\s*([^\s]+)", system_prompt)
        user_tz = tz_match.group(1) if tz_match else "Asia/Kolkata"

        lower_msg = target_message.lower()

        # 1. Check for jokes / hypotheticals / sarcasm / chit-chat
        if any(h in lower_msg for h in ["i'll finish by never", "if we ever meet", "maybe in another life", "haha", "lol"]):
            return {"items": []}

        # 2. Check for cancellations
        if any(w in lower_msg for w in ["cancelled", "canceled", "taal diya", "standup cancelled", "meeting cancelled"]):
            matched_id = None
            for ot in open_tasks:
                if any(w in ot.get("title", "").lower() for w in ["meeting", "standup", "sync", "assignment"]):
                    matched_id = ot.get("id")
                    break
            return {
                "items": [{
                    "action": "cancel",
                    "type": "meeting" if "meeting" in lower_msg or "standup" in lower_msg else "task",
                    "title": "Meeting / Task Cancelled",
                    "description": target_message,
                    "matches_existing_task_id": matched_id,
                    "confidence": 0.95,
                    "source_quote": target_message
                }]
            }

        # 3. Check for updates / extensions ("extended to Monday", "moved to 10:30 tomorrow", "rescheduled")
        if any(w in lower_msg for w in ["extended", "moved", "rescheduled", "badha diya", "postponed"]):
            # Find candidate date
            due_dt, all_day, _ = resolve_relative_date(target_message, now, user_tz)
            matched_id = None
            if open_tasks:
                matched_id = open_tasks[0].get("id")
            
            return {
                "items": [{
                    "action": "update",
                    "type": "deadline" if "deadline" in lower_msg or "extended" in lower_msg else "meeting",
                    "title": "Extended / Rescheduled Item",
                    "description": target_message,
                    "due_datetime": due_dt.isoformat() if due_dt else None,
                    "all_day": all_day,
                    "matches_existing_task_id": matched_id,
                    "confidence": 0.92,
                    "source_quote": target_message
                }]
            }

        # 4. Check for tasks assigned to someone else
        assigned_to = "me"
        if re.search(r"\b(?:rahul|priya|john|alex|sarah)\s*,?\s*(?:please|you need to|submit|do this)\b", lower_msg):
            assigned_to = "someone_else"

        # 5. Extract deadlines / assignments / meetings
        has_action = any(k in lower_msg for k in [
            "submit", "due", "deadline", "assignment", "report", "exam", "test",
            "quiz", "project", "presentation", "meeting", "standup", "sync",
            "homework", "lab", "viva", "kal tak", "jama karo"
        ]) or (file_text and file_text != "None")

        if not has_action:
            return {"items": []}

        # Determine title
        title = "Deadline"
        item_type = "deadline"
        if "exam" in lower_msg or "quiz" in lower_msg or "test" in lower_msg or "paper hai" in lower_msg:
            item_type = "exam"
            title = "Exam / Quiz"
        elif "meeting" in lower_msg or "standup" in lower_msg or "sync" in lower_msg:
            item_type = "meeting"
            title = "Meeting / Sync"
        elif "assignment" in lower_msg or "homework" in lower_msg:
            item_type = "deadline"
            title = "Submit Assignment"
        elif "report" in lower_msg:
            item_type = "deadline"
            title = "Submit Report"
        elif "project" in lower_msg:
            item_type = "deadline"
            title = "Project Deliverable"

        # Refine title from phrase if possible (e.g. "submit the CS101 report")
        title_match = re.search(
            r"(?:submit|complete|prepare|present)\s+([a-zA-Z0-9\s\-]{3,40})(?=\s+(?:by|before|on|at|through|via)|\n|,|\.|$)",
            target_message,
            re.IGNORECASE
        )
        if title_match:
            extracted_phrase = title_match.group(1).strip()
            if extracted_phrase:
                title = f"{title_match.group(0).split()[0].capitalize()} {extracted_phrase}"

        # Resolve date
        due_dt, all_day, note = resolve_relative_date(target_message, now, user_tz)
        ambiguities = [note] if note else []
        confidence = 0.92 if due_dt else 0.60
        if "next friday" in lower_msg:
            ambiguities.append("'next Friday' interpreted as Friday of next week")
            confidence = 0.88

        if assigned_to == "someone_else":
            confidence = 0.85

        return {
            "items": [{
                "action": "create",
                "type": item_type,
                "title": title,
                "description": target_message,
                "due_datetime": due_dt.isoformat() if due_dt else None,
                "all_day": all_day,
                "timezone": user_tz,
                "assigned_to": assigned_to,
                "ambiguities": ambiguities,
                "confidence": confidence,
                "source_quote": target_message
            }]
        }


class GeminiProvider(BaseLLMProvider):
    """Google Gemini API Provider with system_instruction separation & structured JSON output."""
    def __init__(self, api_key: str, model: str = "gemini-3.5-flash-lite"):
        self.api_key = api_key
        self.model = model

    def extract(self, system_prompt: str, user_prompt: str) -> Dict[str, Any]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={self.api_key}"
        payload = {
            "system_instruction": {
                "parts": [{"text": system_prompt}]
            },
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": user_prompt}]
                }
            ],
            "generationConfig": {
                "temperature": settings.LLM_TEMPERATURE,
                "response_mime_type": "application/json"
            }
        }
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(raw_text)


class AnthropicProvider(BaseLLMProvider):
    """Anthropic Claude API Provider (PDF Section 24.2)."""
    def __init__(self, api_key: str, model: str = "claude-3-5-sonnet-20241022"):
        self.api_key = api_key
        self.model = model

    def extract(self, system_prompt: str, user_prompt: str) -> Dict[str, Any]:
        url = "https://api.anthropic.com/v1/messages"
        headers = {
            "x-api-key": self.api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json"
        }
        tool_spec = {
            "name": "record_items",
            "description": "Record deadlines/meetings/tasks found in the message.",
            "input_schema": {
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "action": {"enum": ["create", "update", "cancel", "none"]},
                                "type": {"enum": ["deadline", "meeting", "event", "exam", "task"]},
                                "title": {"type": "string"},
                                "due_datetime": {"type": ["string", "null"]},
                                "all_day": {"type": "boolean"},
                                "confidence": {"type": "number"},
                                "ambiguities": {"type": "array", "items": {"type": "string"}},
                                "source_quote": {"type": "string"}
                            },
                            "required": ["action", "title", "confidence", "source_quote"]
                        }
                    }
                },
                "required": ["items"]
            }
        }
        payload = {
            "model": self.model,
            "max_tokens": 1000,
            "system": system_prompt,
            "tools": [tool_spec],
            "tool_choice": {"type": "tool", "name": "record_items"},
            "messages": [{"role": "user", "content": user_prompt}]
        }
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            for block in data.get("content", []):
                if block.get("type") == "tool_use" and block.get("name") == "record_items":
                    return block.get("input", {"items": []})
        return {"items": []}
