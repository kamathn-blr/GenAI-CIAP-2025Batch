from datetime import datetime, timezone
from . import db

class UserSetting(db.Model):
    __tablename__ = "user_settings"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    display_name = db.Column(db.String(120), nullable=True)
    theme = db.Column(db.String(20), default="light", nullable=False) # "light" or "dark"
    default_study_hours = db.Column(db.Float, default=3.0, nullable=False)
    preferred_study_time = db.Column(db.String(50), default="Evening", nullable=False)
    notify_deadline_days = db.Column(db.Integer, default=2, nullable=False)
    notify_overdue = db.Column(db.Boolean, default=True, nullable=False)
    timezone = db.Column(db.String(50), default="Asia/Kolkata", nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "display_name": self.display_name or "",
            "theme": self.theme,
            "default_study_hours": self.default_study_hours,
            "preferred_study_time": self.preferred_study_time,
            "notify_deadline_days": self.notify_deadline_days,
            "notify_overdue": self.notify_overdue,
            "timezone": self.timezone or "Asia/Kolkata"
        }
