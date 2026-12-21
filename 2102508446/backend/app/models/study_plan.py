from datetime import datetime, timezone
from . import db

class StudyPlan(db.Model):
    __tablename__ = "study_plans"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = db.Column(db.String(200), nullable=False)
    target_date_range = db.Column(db.String(100), nullable=True)
    study_hours_per_day = db.Column(db.Float, default=3.0, nullable=False)
    preferred_time = db.Column(db.String(50), default="Evening", nullable=True)
    raw_ai_response = db.Column(db.Text, nullable=True)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    sessions = db.relationship("StudySession", backref="plan", lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "title": self.title,
            "target_date_range": self.target_date_range,
            "study_hours_per_day": self.study_hours_per_day,
            "preferred_time": self.preferred_time,
            "is_active": self.is_active,
            "sessions": [s.to_dict() for s in self.sessions] if self.sessions else [],
            "created_at": self.created_at.isoformat() if self.created_at else None
        }

class StudySession(db.Model):
    __tablename__ = "study_sessions"

    id = db.Column(db.Integer, primary_key=True)
    study_plan_id = db.Column(db.Integer, db.ForeignKey("study_plans.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    day_of_week = db.Column(db.String(20), nullable=False) # e.g. Monday, Tuesday...
    date_str = db.Column(db.String(20), nullable=True)     # YYYY-MM-DD
    start_time = db.Column(db.String(20), nullable=False)  # e.g. "09:00 AM"
    end_time = db.Column(db.String(20), nullable=False)    # e.g. "10:30 AM"
    subject = db.Column(db.String(100), nullable=False)
    topic_or_activity = db.Column(db.String(255), nullable=True)
    is_completed = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "study_plan_id": self.study_plan_id,
            "user_id": self.user_id,
            "day_of_week": self.day_of_week,
            "date_str": self.date_str,
            "start_time": self.start_time,
            "end_time": self.end_time,
            "subject": self.subject,
            "topic_or_activity": self.topic_or_activity,
            "is_completed": self.is_completed,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }
