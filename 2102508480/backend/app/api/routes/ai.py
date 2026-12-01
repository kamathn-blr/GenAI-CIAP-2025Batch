from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_authorized_project, get_current_user, require_project_leader
from app.core.config import get_settings
from app.database.session import get_db
from app.middleware.rate_limit import limiter
from app.models.collaboration import ChatConversation
from app.models.project import Milestone
from app.models.task import Task
from app.models.team import TeamMember
from app.models.user import User
from app.schemas.ai import (
    ApplyAssignmentsRequest,
    ApplyDeadlinesRequest,
    AssignTasksOutput,
    AssignTasksRequest,
    BulkTaskSaveRequest,
    ChatConversationOut,
    ChatRequest,
    ChatResponse,
    GeneratePlanRequest,
    GenerateTasksRequest,
    GeneratedTasksOutput,
    MeetingNotesOutput,
    MeetingNotesRequest,
    ProjectPlanOutput,
    ProjectSummaryRequest,
    RiskAnalysisOutput,
    SuggestDeadlinesOutput,
    SuggestDeadlinesRequest,
)
from app.services.ai_service import (
    AIServiceError,
    analyze_project_risks_ai,
    extract_meeting_tasks_ai,
    generate_project_plan_ai,
    generate_project_summary_ai,
    generate_tasks_ai,
    run_chat_turn,
    suggest_deadlines_ai,
    suggest_task_assignments_ai,
)
from app.services.project_service import create_task_record

router = APIRouter(prefix="/ai", tags=["Generative AI"])
settings = get_settings()


def _parse_iso_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


@router.get("/conversations", response_model=List[ChatConversationOut])
def list_conversations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(ChatConversation)
        .options(joinedload(ChatConversation.messages))
        .filter(ChatConversation.user_id == current_user.id)
        .order_by(ChatConversation.updated_at.desc())
        .all()
    )


@router.get("/conversations/{conversation_id}", response_model=ChatConversationOut)
def get_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    convo = (
        db.query(ChatConversation)
        .options(joinedload(ChatConversation.messages))
        .filter(ChatConversation.id == conversation_id, ChatConversation.user_id == current_user.id)
        .first()
    )
    if not convo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    return convo


@router.delete("/conversations/{conversation_id}", status_code=status.HTTP_200_OK)
def delete_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    convo = (
        db.query(ChatConversation)
        .filter(ChatConversation.id == conversation_id, ChatConversation.user_id == current_user.id)
        .first()
    )
    if not convo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    db.delete(convo)
    db.commit()
    return {"message": "Conversation deleted."}


@router.post("/chat", response_model=ChatResponse)
@limiter.limit(settings.AI_RATE_LIMIT)
def chat_with_assistant(
    request: Request,
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return run_chat_turn(
            db,
            user=current_user,
            message_text=payload.message,
            conversation_id=payload.conversation_id,
            project_id=payload.project_id,
            confirm_action=payload.confirm_action,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/generate-plan", response_model=ProjectPlanOutput)
@limiter.limit(settings.AI_RATE_LIMIT)
def generate_plan(
    request: Request,
    payload: GeneratePlanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.project_id:
        get_authorized_project(db, payload.project_id, current_user.id)
    try:
        return generate_project_plan_ai(
            project_description=payload.project_description,
            team_size=payload.team_size,
            duration_days=payload.duration_days,
            start_date=payload.start_date,
            deadline=payload.deadline,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/generate-tasks", response_model=GeneratedTasksOutput)
@limiter.limit(settings.AI_RATE_LIMIT)
def generate_tasks(
    request: Request,
    payload: GenerateTasksRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return generate_tasks_ai(
            db,
            user=current_user,
            project_id=payload.project_id,
            prompt_text=payload.prompt,
            count=payload.count,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/assign-tasks", response_model=AssignTasksOutput)
@limiter.limit(settings.AI_RATE_LIMIT)
def assign_tasks(
    request: Request,
    payload: AssignTasksRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_project_leader(db, payload.project_id, current_user.id)
    try:
        return suggest_task_assignments_ai(
            db,
            user=current_user,
            project_id=payload.project_id,
            instructions=payload.instructions,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/suggest-deadlines", response_model=SuggestDeadlinesOutput)
@limiter.limit(settings.AI_RATE_LIMIT)
def suggest_deadlines(
    request: Request,
    payload: SuggestDeadlinesRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_project_leader(db, payload.project_id, current_user.id)
    try:
        return suggest_deadlines_ai(
            db,
            user=current_user,
            project_id=payload.project_id,
            target_deadline=payload.target_deadline,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/project-summary")
@limiter.limit(settings.AI_RATE_LIMIT)
def project_summary(
    request: Request,
    payload: ProjectSummaryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return generate_project_summary_ai(db, user=current_user, project_id=payload.project_id)
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/risk-analysis", response_model=RiskAnalysisOutput)
@limiter.limit(settings.AI_RATE_LIMIT)
def risk_analysis(
    request: Request,
    payload: ProjectSummaryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return analyze_project_risks_ai(db, user=current_user, project_id=payload.project_id)
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/meeting-notes", response_model=MeetingNotesOutput)
@limiter.limit(settings.AI_RATE_LIMIT)
def meeting_notes_to_tasks(
    request: Request,
    payload: MeetingNotesRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return extract_meeting_tasks_ai(
            db,
            user=current_user,
            project_id=payload.project_id,
            title=payload.title or "Meeting Notes",
            raw_notes=payload.raw_notes,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/save-generated-tasks", status_code=status.HTTP_201_CREATED)
def save_generated_tasks(
    payload: BulkTaskSaveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project, team_membership = get_authorized_project(db, payload.project_id, current_user.id)
    is_leader = bool(team_membership and team_membership.role == "Team Leader")

    created_ids: List[str] = []
    for item in payload.tasks:
        assigned_to = item.assigned_to if is_leader or item.assigned_to == current_user.id else None
        task = create_task_record(
            db,
            project=project,
            creator_id=current_user.id,
            title=item.title,
            description=item.description,
            priority=item.priority,
            status=item.status,
            assigned_to=assigned_to,
            deadline=item.deadline,
            estimated_effort_hours=item.estimated_effort_hours,
        )
        created_ids.append(task.id)

    if payload.milestones and is_leader:
        for ms in payload.milestones:
            db.add(
                Milestone(
                    project_id=project.id,
                    title=ms.title,
                    description=ms.description,
                    due_date=_parse_iso_dt(ms.due_date),
                )
            )

    db.commit()
    return {"created_count": len(created_ids), "task_ids": created_ids}


@router.post("/apply-assignments", status_code=status.HTTP_200_OK)
def apply_assignments(
    payload: ApplyAssignmentsRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = require_project_leader(db, payload.project_id, current_user.id)
    team_user_ids = {
        tm.user_id
        for tm in db.query(TeamMember).filter(TeamMember.team_id == project.team_id).all()
    }
    updated = 0
    for item in payload.assignments:
        tid = item.get("task_id")
        uid = item.get("user_id")
        if not tid:
            continue
        task = db.query(Task).filter(Task.id == tid, Task.project_id == project.id).first()
        if task and (uid is None or uid in team_user_ids):
            task.assigned_to = uid
            updated += 1
    db.commit()
    return {"updated_count": updated}


@router.post("/apply-deadlines", status_code=status.HTTP_200_OK)
def apply_deadlines(
    payload: ApplyDeadlinesRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = require_project_leader(db, payload.project_id, current_user.id)
    updated = 0
    for item in payload.deadlines:
        tid = item.get("task_id")
        dl = _parse_iso_dt(item.get("deadline"))
        sd = _parse_iso_dt(item.get("start_date"))
        if not tid:
            continue
        task = db.query(Task).filter(Task.id == tid, Task.project_id == project.id).first()
        if task:
            if dl:
                task.deadline = dl
            if sd:
                task.start_date = sd
            updated += 1
    db.commit()
    return {"updated_count": updated}
