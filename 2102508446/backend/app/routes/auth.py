from flask import Blueprint, request
from app.models import db, User, UserSetting
from app.utils.auth import generate_token, token_required
from app.utils.responses import success_response, error_response
from app.utils.validators import is_valid_email

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json() or {}
    username = (data.get("username") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    full_name = (data.get("full_name") or username).strip()

    if not username or len(username) < 3:
        return error_response("Username must be at least 3 characters long", status_code=400)
    if not is_valid_email(email):
        return error_response("Invalid email format", status_code=400)
    if not password or len(password) < 6:
        return error_response("Password must be at least 6 characters long", status_code=400)

    if User.query.filter_by(username=username).first():
        return error_response("Username is already taken", status_code=409)
    if User.query.filter_by(email=email).first():
        return error_response("Email is already registered", status_code=409)

    user = User(username=username, email=email, full_name=full_name)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    # Create default settings
    settings = UserSetting(
        user_id=user.id,
        display_name=full_name,
        theme="light",
        default_study_hours=3.0,
        preferred_study_time="Evening",
        notify_deadline_days=2,
        notify_overdue=True
    )
    db.session.add(settings)
    db.session.commit()

    token = generate_token(user.id)
    return success_response({
        "user": user.to_dict(),
        "token": token
    }, message="Registration successful", status_code=201)

@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json() or {}
    identifier = (data.get("identifier") or data.get("email") or data.get("username") or "").strip()
    password = data.get("password") or ""

    if not identifier or not password:
        return error_response("Please provide both email/username and password", status_code=400)

    # Allow login with either email or username
    user = User.query.filter(
        (User.email == identifier.lower()) | (User.username == identifier)
    ).first()

    if not user or not user.check_password(password):
        return error_response("Invalid username/email or password", status_code=401)

    token = generate_token(user.id)
    return success_response({
        "user": user.to_dict(),
        "token": token
    }, message="Login successful")

@auth_bp.route("/me", methods=["GET"])
@token_required
def get_me(current_user):
    settings = current_user.settings
    return success_response({
        "user": current_user.to_dict(),
        "settings": settings.to_dict() if settings else None
    })

@auth_bp.route("/logout", methods=["POST"])
@token_required
def logout(current_user):
    return success_response(message="Logged out successfully")
