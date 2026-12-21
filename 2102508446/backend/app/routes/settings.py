from flask import Blueprint, request
from app.models import db, UserSetting
from app.utils.auth import token_required
from app.utils.responses import success_response, error_response
from app.utils.validators import is_valid_email

settings_bp = Blueprint("settings", __name__, url_prefix="/api/settings")

@settings_bp.route("", methods=["GET"])
@token_required
def get_settings(current_user):
    settings = current_user.settings
    if not settings:
        settings = UserSetting(user_id=current_user.id, display_name=current_user.full_name or current_user.username)
        db.session.add(settings)
        db.session.commit()

    return success_response({
        "profile": {
            "id": current_user.id,
            "username": current_user.username,
            "email": current_user.email,
            "full_name": current_user.full_name
        },
        "settings": settings.to_dict()
    })

@settings_bp.route("", methods=["PUT"])
@token_required
def update_settings(current_user):
    data = request.get_json() or {}
    settings = current_user.settings
    if not settings:
        settings = UserSetting(user_id=current_user.id)
        db.session.add(settings)

    # Update profile fields
    if "full_name" in data:
        current_user.full_name = str(data["full_name"]).strip()
        settings.display_name = current_user.full_name

    if "email" in data:
        new_email = str(data["email"]).strip().lower()
        if not is_valid_email(new_email):
            return error_response("Invalid email format", status_code=400)
        current_user.email = new_email

    # Update settings fields
    if "theme" in data and data["theme"] in ["light", "dark"]:
        settings.theme = data["theme"]

    if "default_study_hours" in data:
        try:
            settings.default_study_hours = max(0.5, min(16.0, float(data["default_study_hours"])))
        except (ValueError, TypeError):
            pass

    if "preferred_study_time" in data:
        settings.preferred_study_time = str(data["preferred_study_time"]).strip()

    if "notify_deadline_days" in data:
        try:
            settings.notify_deadline_days = max(1, min(14, int(data["notify_deadline_days"])))
        except (ValueError, TypeError):
            pass

    if "notify_overdue" in data:
        settings.notify_overdue = bool(data["notify_overdue"])

    db.session.commit()
    return success_response({
        "profile": {
            "id": current_user.id,
            "username": current_user.username,
            "email": current_user.email,
            "full_name": current_user.full_name
        },
        "settings": settings.to_dict()
    }, message="Settings updated successfully")
