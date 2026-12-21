from datetime import datetime, timezone
from . import db

class Task(db.Model):
    __tablename__ = "tasks"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=True)
    subject = db.Column(db.String(100), nullable=True, index=True)
    priority = db.Column(db.String(20), default="Medium", nullable=False)  # Critical, High, Medium, Low
    status = db.Column(db.String(20), default="Pending", nullable=False, index=True)  # Pending, In Progress, Completed
    deadline = db.Column(db.DateTime, nullable=True, index=True)
    estimated_duration = db.Column(db.Integer, default=60, nullable=True)  # in minutes
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    subtasks = db.relationship("Subtask", backref="task", lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "title": self.title,
            "description": self.description or "",
            "subject": self.subject or "General",
            "priority": self.priority,
            "status": self.status,
            "deadline": self.deadline.isoformat() if self.deadline else None,
            "estimated_duration": self.estimated_duration or 0,
            "subtasks": [s.to_dict() for s in self.subtasks] if self.subtasks else [],
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }
