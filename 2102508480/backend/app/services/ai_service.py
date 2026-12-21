from datetime import datetime, timedelta, timezone
import json
import logging
from typing import Any, Dict, List, Optional, Tuple, Type, TypeVar
from google import genai
from google.genai import types
from pydantic import BaseModel
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_authorized_project
from app.core.config import get_settings
from app.models.collaboration import ChatConversation, ChatMessage, MeetingNote
from app.models.project import Project
from app.models.task import Task
from app.models.team import TeamMember
from app.models.user import User
from app.prompts.system_prompts import (
    DEADLINE_SUGGESTION_PROMPT,
    MEETING_NOTES_PROMPT,
    PROJECT_PLANNER_PROMPT,
    PROJECT_SUMMARY_PROMPT,
    RISK_ANALYSIS_PROMPT,
    SYSTEM_INSTRUCTION,
    TASK_ASSIGNMENT_PROMPT,
    TASK_GENERATOR_PROMPT,
)
from app.schemas.ai import (
    AssignTasksOutput,
    GeneratedTasksOutput,
    MeetingNotesOutput,
    ProjectPlanOutput,
    RiskAnalysisOutput,
    SuggestDeadlinesOutput,
)
from app.services import ai_tools
from app.services.project_service import _ensure_aware, compute_project_stats

logger = logging.getLogger(__name__)
TModel = TypeVar("TModel", bound=BaseModel)


class AIServiceError(Exception):
    def __init__(self, message: str, status_code: int = 503):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


FALLBACK_MODELS = [
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
]


def _get_gemini_client() -> Tuple[genai.Client, str]:
    settings = get_settings()
    if not settings.GEMINI_API_KEY or settings.GEMINI_API_KEY == "your-gemini-api-key-here":
        raise AIServiceError(
            "Google Gemini API key is not configured. Set GEMINI_API_KEY in backend/.env to enable AI features.",
            status_code=503,
        )
    client = genai.Client(
        api_key=settings.GEMINI_API_KEY,
        http_options=types.HttpOptions(retry_options=types.HttpRetryOptions(attempts=2)),
    )
    return client, settings.GEMINI_MODEL


def _is_retryable_model_error(exc: Exception) -> bool:
    msg = str(exc)
    return any(code in msg for code in ("503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED", "404", "NOT_FOUND"))


def _generate_with_fallback(
    client: genai.Client,
    primary_model: str,
    *,
    contents: Any,
    config: Optional[types.GenerateContentConfig] = None,
) -> Any:
    models_to_try: List[str] = []
    for candidate in [primary_model, *FALLBACK_MODELS]:
        if candidate and candidate not in models_to_try:
            models_to_try.append(candidate)

    last_exc: Optional[Exception] = None
    for idx, model_name in enumerate(models_to_try):
        try:
            kwargs: Dict[str, Any] = {"model": model_name, "contents": contents}
            if config is not None:
                kwargs["config"] = config
            return client.models.generate_content(**kwargs)
        except Exception as exc:
            last_exc = exc
            if _is_retryable_model_error(exc) and idx < len(models_to_try) - 1:
                logger.warning("Gemini model %s unavailable (%s); falling back to next model.", model_name, exc)
                continue
            raise
    if last_exc:
        raise last_exc
    raise RuntimeError("No Gemini models configured.")


def _extract_usage(response: Any) -> Optional[Dict[str, Any]]:
    meta = getattr(response, "usage_metadata", None)
    if not meta:
        return None
    return {
        "prompt_tokens": getattr(meta, "prompt_token_count", None),
        "candidates_tokens": getattr(meta, "candidates_token_count", None),
        "total_tokens": getattr(meta, "total_token_count", None),
    }


def _wrap_gemini_error(exc: Exception, prefix: str = "Gemini AI request failed") -> AIServiceError:
    msg = str(exc)
    if "503" in msg or "UNAVAILABLE" in msg:
        return AIServiceError(
            "Google Gemini is temporarily experiencing high demand. Please wait a few seconds and try again.",
            status_code=503,
        )
    if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
        return AIServiceError(
            "Gemini API rate limit or quota reached. Please try again shortly.",
            status_code=429,
        )
    return AIServiceError(f"{prefix}: {msg}", status_code=502)


def _generate_structured(prompt: str, schema_cls: Type[TModel]) -> TModel:
    client, model = _get_gemini_client()
    try:
        response = _generate_with_fallback(
            client,
            model,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=schema_cls,
                temperature=0.3,
            ),
        )
        raw_text = response.text or ""
        return schema_cls.model_validate_json(raw_text)
    except AIServiceError:
        raise
    except Exception as exc:
        logger.exception("Gemini structured generation failed: %s", exc)
        raise _wrap_gemini_error(exc)


def generate_project_plan_ai(
    *,
    project_description: str,
    team_size: int,
    duration_days: int,
    start_date: Optional[datetime],
    deadline: Optional[datetime],
) -> ProjectPlanOutput:
    start = start_date or datetime.now(timezone.utc)
    end = deadline or (start + timedelta(days=duration_days))
    prompt = PROJECT_PLANNER_PROMPT.format(
        description=project_description,
        team_size=team_size,
        duration_days=duration_days,
        start_date=start.date().isoformat(),
        deadline=end.date().isoformat(),
    )
    return _generate_structured(prompt, ProjectPlanOutput)


def generate_tasks_ai(
    db: Session,
    *,
    user: User,
    project_id: str,
    prompt_text: str,
    count: int,
) -> GeneratedTasksOutput:
    project, _ = get_authorized_project(db, project_id, user.id)
    existing = [t.title for t in db.query(Task).filter(Task.project_id == project.id).all()]
    prompt = TASK_GENERATOR_PROMPT.format(
        count=count,
        project_name=project.name,
        project_description=project.description or "No additional description",
        project_deadline=project.deadline.date().isoformat() if project.deadline else "Unspecified",
        prompt=prompt_text,
        existing_tasks=", ".join(existing) if existing else "None",
    )
    return _generate_structured(prompt, GeneratedTasksOutput)


def suggest_task_assignments_ai(
    db: Session,
    *,
    user: User,
    project_id: str,
    instructions: Optional[str],
) -> AssignTasksOutput:
    project, _ = get_authorized_project(db, project_id, user.id)
    tasks = (
        db.query(Task)
        .filter(Task.project_id == project.id, Task.status != "Completed")
        .all()
    )
    if not tasks:
        return AssignTasksOutput(
            strategy_summary="There are no pending tasks in this project to assign.",
            assignments=[],
        )

    members = (
        db.query(TeamMember)
        .options(joinedload(TeamMember.user))
        .filter(TeamMember.team_id == project.team_id)
        .all()
    )
    tasks_data = [
        {
            "task_id": t.id,
            "title": t.title,
            "description": t.description or "",
            "priority": t.priority,
            "estimated_effort_hours": t.estimated_effort_hours or 4.0,
            "current_assignee_id": t.assigned_to,
        }
        for t in tasks
    ]
    members_data = []
    for tm in members:
        active_tasks = [t for t in tasks if t.assigned_to == tm.user_id]
        hours = sum(float(t.estimated_effort_hours or 4.0) for t in active_tasks)
        members_data.append(
            {
                "user_id": tm.user_id,
                "name": tm.user.full_name,
                "role": tm.role,
                "skills": tm.user.skills or [],
                "active_task_count": len(active_tasks),
                "current_workload_hours": hours,
            }
        )

    prompt = TASK_ASSIGNMENT_PROMPT.format(
        project_name=project.name,
        instructions=instructions or "Balance workload fairly while matching member skills.",
        tasks_json=json.dumps(tasks_data, indent=2),
        members_json=json.dumps(members_data, indent=2),
    )
    result = _generate_structured(prompt, AssignTasksOutput)

    valid_user_ids = {m["user_id"]: m for m in members_data}
    valid_task_ids = {t.id for t in tasks}
    cleaned = []
    for item in result.assignments:
        if item.task_id in valid_task_ids:
            if item.recommended_user_id not in valid_user_ids:
                item.recommended_user_id = None
            else:
                item.current_workload_hours = valid_user_ids[item.recommended_user_id]["current_workload_hours"]
                item.recommended_user_name = valid_user_ids[item.recommended_user_id]["name"]
            cleaned.append(item)
    result.assignments = cleaned
    return result


def suggest_deadlines_ai(
    db: Session,
    *,
    user: User,
    project_id: str,
    target_deadline: Optional[datetime],
) -> SuggestDeadlinesOutput:
    project, _ = get_authorized_project(db, project_id, user.id)
    deadline_dt = target_deadline or project.deadline
    if not deadline_dt:
        deadline_dt = datetime.now(timezone.utc) + timedelta(days=21)

    tasks = (
        db.query(Task)
        .options(joinedload(Task.dependencies))
        .filter(Task.project_id == project.id, Task.status != "Completed")
        .all()
    )
    tasks_data = [
        {
            "task_id": t.id,
            "title": t.title,
            "priority": t.priority,
            "estimated_effort_hours": t.estimated_effort_hours or 4.0,
            "dependency_ids": [d.depends_on_task_id for d in t.dependencies],
        }
        for t in tasks
    ]
    prompt = DEADLINE_SUGGESTION_PROMPT.format(
        project_name=project.name,
        start_date=project.start_date.date().isoformat() if project.start_date else datetime.now(timezone.utc).date().isoformat(),
        target_deadline=deadline_dt.date().isoformat(),
        today=datetime.now(timezone.utc).date().isoformat(),
        tasks_json=json.dumps(tasks_data, indent=2),
    )
    result = _generate_structured(prompt, SuggestDeadlinesOutput)

    # Guard against deadlines exceeding project deadline without warning
    target_date_str = deadline_dt.date().isoformat()
    valid_task_ids = {t.id for t in tasks}
    filtered = []
    exceeded = False
    for d in result.deadlines:
        if d.task_id in valid_task_ids:
            if d.suggested_deadline > target_date_str:
                exceeded = True
            filtered.append(d)
    if exceeded and not any("deadline" in w.lower() for w in result.warnings):
        result.warnings.append(f"Warning: One or more suggested dates extend past the target deadline ({target_date_str}).")
    result.deadlines = filtered
    return result


def analyze_project_risks_ai(db: Session, *, user: User, project_id: str) -> RiskAnalysisOutput:
    project, _ = get_authorized_project(db, project_id, user.id)
    stats = compute_project_stats(db, project.id)
    now = datetime.now(timezone.utc)
    tasks = (
        db.query(Task)
        .options(joinedload(Task.assignee), joinedload(Task.dependencies))
        .filter(Task.project_id == project.id)
        .all()
    )
    members = (
        db.query(TeamMember)
        .options(joinedload(TeamMember.user))
        .filter(TeamMember.team_id == project.team_id)
        .all()
    )
    tasks_data = [
        {
            "title": t.title,
            "status": t.status,
            "priority": t.priority,
            "assignee": t.assignee.full_name if t.assignee else "Unassigned",
            "deadline": t.deadline.isoformat() if t.deadline else None,
            "is_overdue": bool(t.deadline and t.status != "Completed" and _ensure_aware(t.deadline) < now),
            "dependency_count": len(t.dependencies),
        }
        for t in tasks
    ]
    workload_data = [
        {
            "member": tm.user.full_name,
            "pending_tasks": sum(1 for t in tasks if t.assigned_to == tm.user_id and t.status != "Completed"),
            "completed_tasks": sum(1 for t in tasks if t.assigned_to == tm.user_id and t.status == "Completed"),
        }
        for tm in members
    ]
    prompt = RISK_ANALYSIS_PROMPT.format(
        project_name=project.name,
        deadline=project.deadline.date().isoformat() if project.deadline else "Unspecified",
        status=project.status,
        stats_json=json.dumps(stats.model_dump(), indent=2),
        tasks_json=json.dumps(tasks_data, indent=2),
        workload_json=json.dumps(workload_data, indent=2),
    )
    return _generate_structured(prompt, RiskAnalysisOutput)


def generate_project_summary_ai(db: Session, *, user: User, project_id: str) -> Dict[str, Any]:
    project, _ = get_authorized_project(db, project_id, user.id)
    stats = compute_project_stats(db, project.id)
    now = datetime.now(timezone.utc)
    tasks = (
        db.query(Task)
        .options(joinedload(Task.assignee))
        .filter(Task.project_id == project.id)
        .all()
    )
    members = (
        db.query(TeamMember)
        .options(joinedload(TeamMember.user))
        .filter(TeamMember.team_id == project.team_id)
        .all()
    )
    member_breakdown = [
        {
            "name": tm.user.full_name,
            "total_tasks": sum(1 for t in tasks if t.assigned_to == tm.user_id),
            "completed_tasks": sum(1 for t in tasks if t.assigned_to == tm.user_id and t.status == "Completed"),
            "pending_tasks": sum(1 for t in tasks if t.assigned_to == tm.user_id and t.status != "Completed"),
        }
        for tm in members
    ]
    overdue = [
        {
            "title": t.title,
            "assignee": t.assignee.full_name if t.assignee else "Unassigned",
            "deadline": t.deadline.date().isoformat() if t.deadline else None,
        }
        for t in tasks
        if t.deadline and t.status != "Completed" and _ensure_aware(t.deadline) < now
    ]
    risks = analyze_project_risks_ai(db, user=user, project_id=project_id)

    client, model = _get_gemini_client()
    prompt = PROJECT_SUMMARY_PROMPT.format(
        project_name=project.name,
        category=project.category,
        status=project.status,
        priority=project.priority,
        deadline=project.deadline.date().isoformat() if project.deadline else "Unspecified",
        stats_json=json.dumps(stats.model_dump(), indent=2),
        member_json=json.dumps(member_breakdown, indent=2),
        overdue_json=json.dumps(overdue, indent=2),
        risks_json=json.dumps(risks.model_dump(), indent=2),
    )
    try:
        resp = _generate_with_fallback(client, model, contents=prompt)
        summary_md = resp.text or ""
    except Exception as exc:
        raise _wrap_gemini_error(exc, "Gemini AI summary failed")

    return {
        "project_id": project.id,
        "project_name": project.name,
        "summary_markdown": summary_md,
        "stats": stats.model_dump(),
        "member_breakdown": member_breakdown,
        "overdue_tasks": overdue,
        "risks": risks.model_dump(),
        "usage": _extract_usage(resp),
    }


def extract_meeting_tasks_ai(
    db: Session,
    *,
    user: User,
    project_id: str,
    title: str,
    raw_notes: str,
) -> MeetingNotesOutput:
    project, _ = get_authorized_project(db, project_id, user.id)
    members = (
        db.query(TeamMember)
        .options(joinedload(TeamMember.user))
        .filter(TeamMember.team_id == project.team_id)
        .all()
    )
    members_data = [{"user_id": tm.user_id, "name": tm.user.full_name} for tm in members]

    prompt = MEETING_NOTES_PROMPT.format(
        project_name=project.name,
        members_json=json.dumps(members_data, indent=2),
        today=datetime.now(timezone.utc).date().isoformat(),
        raw_notes=raw_notes,
    )
    parsed = _generate_structured(prompt, MeetingNotesOutput)

    valid_ids = {m["user_id"]: m["name"] for m in members_data}
    for task_item in parsed.tasks:
        if task_item.assigned_user_id and task_item.assigned_user_id not in valid_ids:
            # Try fallback name match
            matched_id = None
            if task_item.assigned_member_name:
                needle = task_item.assigned_member_name.lower()
                for uid, uname in valid_ids.items():
                    if needle in uname.lower():
                        matched_id = uid
                        task_item.assigned_member_name = uname
                        break
            task_item.assigned_user_id = matched_id

    note = MeetingNote(
        project_id=project.id,
        created_by=user.id,
        title=title,
        raw_notes=raw_notes,
        extracted_tasks=[t.model_dump() for t in parsed.tasks],
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    parsed.note_id = note.id
    return parsed


def _chatbot_tool_declarations() -> types.Tool:
    return types.Tool(
        function_declarations=[
            types.FunctionDeclaration(
                name="get_project_details",
                description="Fetch project overview, deadline, stats, and team members from the database.",
                parameters=types.Schema(
                    type="OBJECT",
                    properties={
                        "project_id": types.Schema(type="STRING", description="Optional project ID"),
                    },
                ),
            ),
            types.FunctionDeclaration(
                name="get_project_tasks",
                description="List tasks in the project, optionally filtered by assignee name or current user.",
                parameters=types.Schema(
                    type="OBJECT",
                    properties={
                        "project_id": types.Schema(type="STRING"),
                        "assignee_name": types.Schema(type="STRING"),
                        "only_mine": types.Schema(type="BOOLEAN"),
                    },
                ),
            ),
            types.FunctionDeclaration(
                name="get_pending_tasks",
                description="Get incomplete tasks across the project or assigned to the current user.",
                parameters=types.Schema(
                    type="OBJECT",
                    properties={
                        "project_id": types.Schema(type="STRING"),
                        "only_mine": types.Schema(type="BOOLEAN"),
                    },
                ),
            ),
            types.FunctionDeclaration(
                name="get_overdue_tasks",
                description="Get overdue tasks with assignee, priority, deadline, and days overdue.",
                parameters=types.Schema(
                    type="OBJECT",
                    properties={
                        "project_id": types.Schema(type="STRING"),
                    },
                ),
            ),
            types.FunctionDeclaration(
                name="calculate_project_progress",
                description="Calculate exact task completion metrics and percentages from PostgreSQL.",
                parameters=types.Schema(
                    type="OBJECT",
                    properties={
                        "project_id": types.Schema(type="STRING"),
                    },
                ),
            ),
            types.FunctionDeclaration(
                name="create_task",
                description="Create a new task in the active project.",
                parameters=types.Schema(
                    type="OBJECT",
                    properties={
                        "title": types.Schema(type="STRING"),
                        "description": types.Schema(type="STRING"),
                        "priority": types.Schema(type="STRING", description="Low, Medium, High, or Critical"),
                        "assignee_name": types.Schema(type="STRING"),
                        "deadline_iso": types.Schema(type="STRING", description="ISO date YYYY-MM-DD"),
                        "project_id": types.Schema(type="STRING"),
                    },
                    required=["title"],
                ),
            ),
            types.FunctionDeclaration(
                name="update_task_status",
                description="Update the status of a task (To Do, In Progress, In Review, Completed).",
                parameters=types.Schema(
                    type="OBJECT",
                    properties={
                        "task_title_or_id": types.Schema(type="STRING"),
                        "new_status": types.Schema(type="STRING"),
                        "project_id": types.Schema(type="STRING"),
                    },
                    required=["task_title_or_id", "new_status"],
                ),
            ),
            types.FunctionDeclaration(
                name="assign_task",
                description="Assign a task to a team member (requires Team Leader role).",
                parameters=types.Schema(
                    type="OBJECT",
                    properties={
                        "task_title_or_id": types.Schema(type="STRING"),
                        "member_name_or_id": types.Schema(type="STRING"),
                        "project_id": types.Schema(type="STRING"),
                    },
                    required=["task_title_or_id", "member_name_or_id"],
                ),
            ),
            types.FunctionDeclaration(
                name="update_task_deadline",
                description="Change the deadline of a task (requires Team Leader role).",
                parameters=types.Schema(
                    type="OBJECT",
                    properties={
                        "task_title_or_id": types.Schema(type="STRING"),
                        "deadline_iso": types.Schema(type="STRING", description="ISO date YYYY-MM-DD"),
                        "project_id": types.Schema(type="STRING"),
                    },
                    required=["task_title_or_id", "deadline_iso"],
                ),
            ),
            types.FunctionDeclaration(
                name="analyze_project_risks",
                description="Analyze project risks based on real task and workload data.",
                parameters=types.Schema(
                    type="OBJECT",
                    properties={
                        "project_id": types.Schema(type="STRING"),
                    },
                ),
            ),
        ]
    )


def run_chat_turn(
    db: Session,
    *,
    user: User,
    message_text: str,
    conversation_id: Optional[str] = None,
    project_id: Optional[str] = None,
    confirm_action: bool = False,
) -> Dict[str, Any]:
    client, model = _get_gemini_client()

    if conversation_id:
        convo = (
            db.query(ChatConversation)
            .filter(ChatConversation.id == conversation_id, ChatConversation.user_id == user.id)
            .first()
        )
        if not convo:
            raise AIServiceError("Conversation not found.", status_code=404)
        if project_id:
            get_authorized_project(db, project_id, user.id)
            convo.project_id = project_id
    else:
        if project_id:
            get_authorized_project(db, project_id, user.id)
        convo = ChatConversation(
            user_id=user.id,
            project_id=project_id,
            title=message_text[:60].strip() or "TeamMate AI Chat",
        )
        db.add(convo)
        db.flush()

    active_project_id = project_id or convo.project_id

    # Save user message
    user_msg = ChatMessage(
        conversation_id=convo.id,
        role="user",
        content=message_text.strip(),
    )
    db.add(user_msg)
    db.flush()

    # Load conversation history for context memory (last 16 messages)
    history_rows = (
        db.query(ChatMessage)
        .filter(ChatMessage.conversation_id == convo.id)
        .order_by(ChatMessage.created_at.asc())
        .all()
    )[-16:]

    accessible_projects = ai_tools._resolve_accessible_projects(db, user.id)
    context_header = (
        f"Authenticated User: {user.full_name} (ID: {user.id})\n"
        f"Active Project ID: {active_project_id or 'None selected'}\n"
        f"Accessible Projects: {', '.join([f'{p.name} ({p.id})' for p in accessible_projects]) or 'None'}\n"
        f"Current UTC Date: {datetime.now(timezone.utc).date().isoformat()}"
    )

    contents: List[types.Content] = []
    for row in history_rows:
        role = "user" if row.role == "user" else "model"
        contents.append(types.Content(role=role, parts=[types.Part.from_text(text=row.content)]))

    config = types.GenerateContentConfig(
        system_instruction=f"{SYSTEM_INSTRUCTION}\n\n{context_header}",
        tools=[_chatbot_tool_declarations()],
        temperature=0.3,
    )

    executed_tools: List[str] = []
    structured_payload: Optional[Dict[str, Any]] = None
    requires_confirmation = False
    pending_action: Optional[Dict[str, Any]] = None
    usage_data: Optional[Dict[str, Any]] = None

    try:
        response = _generate_with_fallback(client, model, contents=contents, config=config)
        usage_data = _extract_usage(response)

        # Tool-calling loop (up to 4 iterations)
        for _ in range(4):
            func_calls = getattr(response, "function_calls", None) or []
            if not func_calls:
                break

            model_parts = []
            tool_response_parts = []
            for fc in func_calls:
                fn_name = fc.name
                args = dict(fc.args or {})
                target_project_id = args.get("project_id") or active_project_id

                # Sensitive mutations ask confirmation unless confirm_action=True
                if fn_name in ("assign_task", "update_task_deadline") and not confirm_action:
                    requires_confirmation = True
                    pending_action = {"tool": fn_name, "arguments": args}
                    result_obj = {
                        "confirmation_required": True,
                        "message": f"Confirm before executing {fn_name} with arguments {args}. Ask the user to click Confirm or reply confirming.",
                    }
                else:
                    result_obj = _dispatch_chat_tool(db, user, fn_name, args, target_project_id)
                    executed_tools.append(fn_name)
                    if isinstance(result_obj, dict):
                        structured_payload = result_obj

                tool_response_parts.append(
                    types.Part.from_function_response(name=fn_name, response={"result": result_obj})
                )

            if response.candidates and response.candidates[0].content:
                contents.append(response.candidates[0].content)
            contents.append(types.Content(role="user", parts=tool_response_parts))

            response = _generate_with_fallback(client, model, contents=contents, config=config)
            usage_data = _extract_usage(response)

        reply_text = response.text or "I processed your request."
    except AIServiceError:
        raise
    except Exception as exc:
        logger.exception("Gemini chat failed: %s", exc)
        raise _wrap_gemini_error(exc, "AI Assistant encountered an error")

    assistant_msg = ChatMessage(
        conversation_id=convo.id,
        role="assistant",
        content=reply_text,
        structured_payload=structured_payload,
        token_usage=usage_data,
    )
    db.add(assistant_msg)
    convo.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(assistant_msg)

    return {
        "conversation_id": convo.id,
        "reply": reply_text,
        "message": assistant_msg,
        "structured_payload": structured_payload,
        "requires_confirmation": requires_confirmation,
        "pending_action": pending_action,
        "tool_actions_executed": executed_tools,
    }


def _dispatch_chat_tool(
    db: Session,
    user: User,
    fn_name: str,
    args: Dict[str, Any],
    project_id: Optional[str],
) -> Dict[str, Any]:
    try:
        if fn_name == "get_project_details":
            return ai_tools.tool_get_project_details(db, user, project_id)
        if fn_name == "get_project_tasks":
            return ai_tools.tool_get_project_tasks(
                db,
                user,
                project_id=project_id,
                assignee_name=args.get("assignee_name"),
                only_mine=bool(args.get("only_mine", False)),
            )
        if fn_name == "get_pending_tasks":
            return ai_tools.tool_get_pending_tasks(
                db,
                user,
                project_id=project_id,
                only_mine=bool(args.get("only_mine", False)),
            )
        if fn_name == "get_overdue_tasks":
            return ai_tools.tool_get_overdue_tasks(db, user, project_id=project_id)
        if fn_name == "calculate_project_progress":
            return ai_tools.tool_calculate_project_progress(db, user, project_id=project_id)
        if fn_name == "create_task":
            return ai_tools.tool_create_task(
                db,
                user,
                title=args.get("title", "Untitled Task"),
                project_id=project_id,
                description=args.get("description"),
                priority=args.get("priority", "Medium"),
                assignee_name=args.get("assignee_name"),
                deadline_iso=args.get("deadline_iso"),
            )
        if fn_name == "update_task_status":
            return ai_tools.tool_update_task_status(
                db,
                user,
                task_title_or_id=args["task_title_or_id"],
                new_status=args["new_status"],
                project_id=project_id,
            )
        if fn_name == "assign_task":
            return ai_tools.tool_assign_task(
                db,
                user,
                task_title_or_id=args["task_title_or_id"],
                member_name_or_id=args["member_name_or_id"],
                project_id=project_id,
            )
        if fn_name == "update_task_deadline":
            return ai_tools.tool_update_task_deadline(
                db,
                user,
                task_title_or_id=args["task_title_or_id"],
                deadline_iso=args["deadline_iso"],
                project_id=project_id,
            )
        if fn_name == "analyze_project_risks":
            return analyze_project_risks_ai(db, user=user, project_id=ai_tools._resolve_project(db, user, project_id).id).model_dump()
        return {"error": f"Unknown tool: {fn_name}"}
    except (ValueError, PermissionError) as exc:
        return {"error": str(exc)}
    except Exception as exc:
        logger.exception("Tool %s execution error: %s", fn_name, exc)
        return {"error": f"Failed to execute {fn_name}: {exc}"}
