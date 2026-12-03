import jwt
from functools import wraps
from datetime import datetime, timezone, timedelta
from flask import request, current_app, jsonify
from app.models import db
from app.models.user import User

def generate_token(user_id: int) -> str:
    """Generate a JWT token for the user that expires in 7 days."""
    payload = {
        "user_id": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
        "iat": datetime.now(timezone.utc)
    }
    secret = current_app.config.get("JWT_SECRET_KEY") or current_app.config.get("SECRET_KEY")
    return jwt.encode(payload, secret, algorithm="HS256")

def decode_token(token: str):
    """Decode and validate a JWT token."""
    secret = current_app.config.get("JWT_SECRET_KEY") or current_app.config.get("SECRET_KEY")
    try:
        payload = jwt.decode(token, secret, algorithms=["HS256"])
        return payload
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None

def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization")
        if not auth_header:
            return jsonify({"success": False, "error": "Authorization header missing"}), 401

        parts = auth_header.split()
        if len(parts) != 2 or parts[0].lower() != "bearer":
            return jsonify({"success": False, "error": "Invalid Authorization header format. Expected 'Bearer <token>'"}), 401

        token = parts[1]
        payload = decode_token(token)
        if not payload:
            return jsonify({"success": False, "error": "Token is invalid or has expired"}), 401

        user = db.session.get(User, payload.get("user_id"))
        if not user:
            return jsonify({"success": False, "error": "User associated with token not found"}), 401

        return f(current_user=user, *args, **kwargs)
    return decorated
