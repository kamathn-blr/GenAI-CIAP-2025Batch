from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()

from .user import User
from .task import Task
from .assignment import Assignment
from .subtask import Subtask
from .study_plan import StudyPlan, StudySession
from .notification import Notification
from .chat_message import ChatMessage
from .user_setting import UserSetting

__all__ = [
    "db",
    "User",
    "Task",
    "Assignment",
    "Subtask",
    "StudyPlan",
    "StudySession",
    "Notification",
    "ChatMessage",
    "UserSetting"
]
