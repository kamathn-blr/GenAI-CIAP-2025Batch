import os
import json
import re
import logging
from typing import Dict, Any, List
from app.ai.base import AIProvider
from app.ai.gemini_client import (
    generate_content,
    GeminiError,
    GeminiAuthError,
    GeminiModelNotFoundError,
    GeminiRateLimitError,
    GeminiSafetyBlockError
)
from app.ai.prompts import (
    TASK_EXTRACTION_PROMPT,
    PRIORITY_RECOMMENDATION_PROMPT,
    ASSIGNMENT_BREAKDOWN_PROMPT,
    STUDY_PLAN_PROMPT,
    CHAT_SYSTEM_PROMPT,
    DAILY_SUMMARY_PROMPT
)

logger = logging.getLogger(__name__)

def clean_json_response(raw_text: str) -> str:
    """Strip markdown codeblocks and whitespace to extract clean JSON."""
    if not raw_text:
        return "{}"
    text = raw_text.strip()
    if text.startswith("```json"):
        text = text[7:]
    elif text.startswith("```"):
        text = text[3:]
    if text.endswith("```"):
        text = text[:-3]
    return text.strip()

class GeminiProvider(AIProvider):
    def __init__(self, api_key: str = None, model: str = None):
        self.api_key = api_key or os.getenv("GEMINI_API_KEY", "")
        self.model = model or os.getenv("GEMINI_MODEL", "gemini-flash-latest")

    def _call_model(self, prompt: str, system_instruction: str = None) -> str:
        """Call Gemini REST API directly via centralized requests client."""
        return generate_content(
            prompt=prompt,
            system_instruction=system_instruction,
            model=self.model,
            api_key=self.api_key
        )

    def extract_task(self, text: str, reference_date: str, weekday: str = "Thursday", timezone: str = "Asia/Kolkata") -> Dict[str, Any]:
        prompt = TASK_EXTRACTION_PROMPT.format(
            reference_date=reference_date,
            weekday=weekday,
            timezone=timezone,
            user_input=text
        )
        raw = self._call_model(prompt)
        cleaned = clean_json_response(raw)

        try:
            data = json.loads(cleaned)
        except json.JSONDecodeError as jde:
            logger.error("Failed to parse Gemini task JSON: %s. Raw: %s", jde, cleaned)
            # Try regex extraction for json object
            match = re.search(r"\{.*\}", cleaned, re.DOTALL)
            if match:
                data = json.loads(match.group(0))
            else:
                raise ValueError("Gemini returned invalid structured format. Please try rephrasing.")

        # Strict schema validation
        title = str(data.get("title", "")).strip() or "Untitled Task"
        subject = str(data.get("subject", "General")).strip() or "General"
        description = str(data.get("description", "")).strip()
        deadline = data.get("deadline")
        if deadline == "" or deadline == "null" or deadline == "None":
            deadline = None

        raw_duration = data.get("estimated_duration", 60)
        try:
            estimated_duration = int(raw_duration) if raw_duration is not None else 60
        except (ValueError, TypeError):
            estimated_duration = 60

        priority = str(data.get("priority", "Medium")).capitalize()
        if priority not in ["Critical", "High", "Medium", "Low"]:
            priority = "Medium"

        return {
            "title": title,
            "subject": subject,
            "description": description,
            "deadline": deadline,
            "estimated_duration": estimated_duration,
            "priority": priority,
            "missing_info_clarification": data.get("missing_info_clarification")
        }

    def recommend_priority(self, task_data: Dict[str, Any], baseline_urgency: str) -> Dict[str, Any]:
        prompt = PRIORITY_RECOMMENDATION_PROMPT.format(
            title=task_data.get("title", ""),
            subject=task_data.get("subject", "General"),
            deadline=task_data.get("deadline", "None"),
            baseline_urgency=baseline_urgency,
            estimated_duration=task_data.get("estimated_duration", 60),
            current_priority=task_data.get("priority", "Medium"),
            status=task_data.get("status", "Pending")
        )
        raw = self._call_model(prompt)
        cleaned = clean_json_response(raw)
        data = json.loads(cleaned)
        rec_prio = data.get("recommended_priority", "Medium")
        if rec_prio not in ["Critical", "High", "Medium", "Low"]:
            rec_prio = "Medium"
        return {
            "recommended_priority": rec_prio,
            "reason": str(data.get("reason", "Based on deadline proximity and workload balance.")),
            "suggested_next_action": str(data.get("suggested_next_action", "Begin by reviewing the requirements and setting a 45-minute focus timer."))
        }

    def breakdown_assignment(self, assignment_data: Dict[str, Any]) -> List[str]:
        prompt = ASSIGNMENT_BREAKDOWN_PROMPT.format(
            title=assignment_data.get("title", ""),
            subject=assignment_data.get("subject", "General"),
            description=assignment_data.get("description", ""),
            difficulty=assignment_data.get("difficulty", "Medium"),
            submission_deadline=assignment_data.get("submission_deadline", "Soon")
        )
        raw = self._call_model(prompt)
        cleaned = clean_json_response(raw)
        data = json.loads(cleaned)
        if isinstance(data, list):
            return [str(item).strip() for item in data if str(item).strip()]
        elif isinstance(data, dict) and "subtasks" in data:
            return [str(item).strip() for item in data["subtasks"] if str(item).strip()]
        return []

    def generate_study_plan(self, planner_input: Dict[str, Any], context_items: Dict[str, Any]) -> Dict[str, Any]:
        tasks_context_lines = []
        for a in context_items.get("assignments", []):
            tasks_context_lines.append(f"- [Assignment] {a.get('title')} ({a.get('subject')}): Due {a.get('submission_deadline')}, Priority {a.get('priority')}")
        for t in context_items.get("tasks", []):
            tasks_context_lines.append(f"- [Task] {t.get('title')} ({t.get('subject')}): Due {t.get('deadline')}, Duration {t.get('estimated_duration')}m")

        prompt = STUDY_PLAN_PROMPT.format(
            available_hours=planner_input.get("available_hours", 3),
            preferred_time=planner_input.get("preferred_time", "Evening"),
            target_days=planner_input.get("target_days", "Next 7 Days"),
            exam_dates=planner_input.get("exam_dates", "None specified"),
            tasks_context="\n".join(tasks_context_lines) or "No pending assignments."
        )
        raw = self._call_model(prompt)
        cleaned = clean_json_response(raw)
        data = json.loads(cleaned)
        return {
            "plan_title": str(data.get("plan_title", "Weekly Smart Study Plan")),
            "summary": str(data.get("summary", "Personalized study schedule optimized for your upcoming deadlines.")),
            "daily_sessions": data.get("daily_sessions", [])
        }

    def generate_daily_summary(self, summary_context: Dict[str, Any]) -> Dict[str, Any]:
        prompt = DAILY_SUMMARY_PROMPT.format(
            current_date=summary_context.get("current_date"),
            completed_tasks=summary_context.get("completed_tasks", 0),
            pending_tasks=summary_context.get("pending_tasks", 0),
            overdue_count=summary_context.get("overdue_count", 0),
            upcoming_count=summary_context.get("upcoming_count", 0),
            pending_items_summary=summary_context.get("pending_items_summary", "No pending tasks.")
        )
        raw = self._call_model(prompt)
        cleaned = clean_json_response(raw)
        data = json.loads(cleaned)
        return {
            "headline": str(data.get("headline", "Daily Academic Overview")),
            "motivational_quote": str(data.get("motivational_quote", "Consistency is the key to mastery.")),
            "key_priorities": data.get("key_priorities", []),
            "recommended_actions": data.get("recommended_actions", []),
            "summary_text": str(data.get("summary_text", ""))
        }

    def chat(self, history: List[Dict[str, str]], user_message: str, db_context: Dict[str, Any]) -> str:
        tasks_fmt = []
        for t in db_context.get("tasks", []):
            tasks_fmt.append(f"- ID {t.get('id')}: '{t.get('title')}' [{t.get('subject')}] Priority: {t.get('priority')}, Status: {t.get('status')}, Deadline: {t.get('deadline')}")

        assignments_fmt = []
        for a in db_context.get("assignments", []):
            assignments_fmt.append(f"- ID {a.get('id')}: '{a.get('title')}' [{a.get('subject')}] Progress: {a.get('completion_percentage')}%, Due: {a.get('submission_deadline')}, Priority: {a.get('priority')}")

        system_instruction = CHAT_SYSTEM_PROMPT.format(
            current_date=db_context.get("current_date", "Today"),
            weekday=db_context.get("weekday", "Thursday"),
            timezone=db_context.get("timezone", "Asia/Kolkata"),
            total_tasks=db_context.get("total_tasks", 0),
            pending_tasks=db_context.get("pending_tasks", 0),
            completed_tasks=db_context.get("completed_tasks", 0),
            overdue_tasks_count=db_context.get("overdue_tasks_count", 0),
            overdue_assignments_count=db_context.get("overdue_assignments_count", 0),
            tasks_list="\n".join(tasks_fmt) if tasks_fmt else "None",
            assignments_list="\n".join(assignments_fmt) if assignments_fmt else "None"
        )

        conversation_lines = []
        for msg in history[-8:]:
            role = "Student" if msg.get("role") == "user" else "Aura"
            conversation_lines.append(f"{role}: {msg.get('content')}")

        conversation_lines.append(f"Student: {user_message}")
        conversation_prompt = "\n".join(conversation_lines)

        return self._call_model(conversation_prompt, system_instruction=system_instruction)
