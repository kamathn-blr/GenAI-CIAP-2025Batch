from datetime import datetime, timezone
from flask import Blueprint, request
from app.models import db, StudyPlan, StudySession, Task, Assignment
from app.utils.auth import token_required
from app.utils.responses import success_response, error_response
from app.ai.factory import get_ai_provider

study_plans_bp = Blueprint("study_plans", __name__, url_prefix="/api/study-plans")

@study_plans_bp.route("", methods=["GET"])
@token_required
def get_study_plans(current_user):
    plans = StudyPlan.query.filter_by(user_id=current_user.id).order_by(StudyPlan.created_at.desc()).all()
    return success_response([p.to_dict() for p in plans])

@study_plans_bp.route("/generate", methods=["POST"])
@token_required
def generate_study_plan(current_user):
    data = request.get_json() or {}
    available_hours = float(data.get("available_hours", 3.0) or 3.0)
    preferred_time = str(data.get("preferred_time", "Evening")).strip()
    target_days = str(data.get("target_days", "Next 7 Days")).strip()
    exam_dates = str(data.get("exam_dates", "")).strip()

    # Query pending tasks and assignments from DB for grounding
    tasks = Task.query.filter_by(user_id=current_user.id).filter(Task.status != "Completed").all()
    assignments = Assignment.query.filter_by(user_id=current_user.id).filter(Assignment.status != "Completed").all()

    context_items = {
        "tasks": [t.to_dict() for t in tasks],
        "assignments": [a.to_dict() for a in assignments]
    }

    planner_input = {
        "available_hours": available_hours,
        "preferred_time": preferred_time,
        "target_days": target_days,
        "exam_dates": exam_dates
    }

    provider = get_ai_provider()
    try:
        plan_data = provider.generate_study_plan(planner_input, context_items)
    except Exception as e:
        # Deterministic fallback schedule if AI fails or key is missing
        days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
        fallback_sessions = []
        subjects = list({a.subject for a in assignments} | {t.subject for t in tasks} | {"Revision", "General"})
        for i, day in enumerate(days):
            subj = subjects[i % len(subjects)]
            fallback_sessions.append({
                "day_of_week": day,
                "start_time": "05:00 PM" if preferred_time == "Evening" else "10:00 AM",
                "end_time": "07:00 PM" if preferred_time == "Evening" else "12:00 PM",
                "subject": subj,
                "topic_or_activity": f"Focused practice and milestone completion for {subj}"
            })
        plan_data = {
            "plan_title": f"Structured Study Schedule ({preferred_time})",
            "summary": "Generated balanced schedule distributed across active subjects.",
            "daily_sessions": fallback_sessions
        }

    # Save to database
    study_plan = StudyPlan(
        user_id=current_user.id,
        title=plan_data.get("plan_title", "Custom Study Schedule"),
        target_date_range=target_days,
        study_hours_per_day=available_hours,
        preferred_time=preferred_time,
        is_active=True
    )
    db.session.add(study_plan)
    db.session.flush()

    # Add sessions
    for session_dict in plan_data.get("daily_sessions", []):
        session = StudySession(
            study_plan_id=study_plan.id,
            user_id=current_user.id,
            day_of_week=session_dict.get("day_of_week", "Monday"),
            date_str=session_dict.get("date_str"),
            start_time=session_dict.get("start_time", "09:00 AM"),
            end_time=session_dict.get("end_time", "10:30 AM"),
            subject=session_dict.get("subject", "General"),
            topic_or_activity=session_dict.get("topic_or_activity", "Study session"),
            is_completed=False
        )
        db.session.add(session)

    db.session.commit()
    return success_response(study_plan.to_dict(), message="Study plan generated and saved successfully", status_code=201)

@study_plans_bp.route("/<int:plan_id>", methods=["DELETE"])
@token_required
def delete_study_plan(current_user, plan_id):
    plan = db.session.get(StudyPlan, plan_id)
    if not plan or plan.user_id != current_user.id:
        return error_response("Study plan not found", status_code=404)

    db.session.delete(plan)
    db.session.commit()
    return success_response(message="Study plan deleted")

@study_plans_bp.route("/sessions/<int:session_id>/toggle", methods=["PATCH"])
@token_required
def toggle_study_session(current_user, session_id):
    session = db.session.get(StudySession, session_id)
    if not session or session.user_id != current_user.id:
        return error_response("Study session not found", status_code=404)

    session.is_completed = not session.is_completed
    db.session.commit()
    return success_response(session.to_dict())
