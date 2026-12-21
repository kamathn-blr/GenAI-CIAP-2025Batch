from datetime import datetime, timezone
from . import db

class Assignment(db.Model):
    __tablename__ = "assignments"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = db.Column(db.String(200), nullable=False)
    subject = db.Column(db.String(100), nullable=False, index=True)
    description = db.Column(db.Text, nullable=True)
    submission_deadline = db.Column(db.DateTime, nullable=False, index=True)
    difficulty = db.Column(db.String(20), default="Medium", nullable=False)  # Easy, Medium, Hard
    priority = db.Column(db.String(20), default="High", nullable=False)      # Critical, High, Medium, Low
    status = db.Column(db.String(20), default="Pending", nullable=False, index=True)  # Pending, In Progress, Completed
    completion_percentage = db.Column(db.Integer, default=0, nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    subtasks = db.relationship("Subtask", backref="assignment", lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        # Calculate completion percentage from milestones if milestones exist
        if self.subtasks and len(self.subtasks) > 0:
            completed_milestones = sum(1 for s in self.subtasks if s.is_completed)
            pct = round((completed_milestones / len(self.subtasks)) * 100)
        else:
            pct = self.completion_percentage or 0

        # Sync status dynamically with percentage
        effective_status = self.status
        if pct == 100:
            effective_status = "Completed"
        elif pct > 0 and self.status == "Pending":
            effective_status = "In Progress"

        return {
            "id": self.id,
            "user_id": self.user_id,
            "title": self.title,
            "subject": self.subject,
            "description": self.description or "",
            "submission_deadline": self.submission_deadline.isoformat() if self.submission_deadline else None,
            "difficulty": self.difficulty,
            "priority": self.priority,
            "status": effective_status,
            "completion_percentage": pct,
            "subtasks": [s.to_dict() for s in self.subtasks] if self.subtasks else [],
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }
