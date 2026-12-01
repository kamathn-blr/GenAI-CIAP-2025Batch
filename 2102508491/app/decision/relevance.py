from typing import Tuple
from app.models.entities import User
from app.models.schemas import ExtractedItem

def check_relevance(item: ExtractedItem, user: User) -> Tuple[bool, str]:
    """
    Check if the task is relevant to this user (PDF Section 10.1 & F11).
    If assigned_to is 'someone_else', drop or store silently.
    """
    if item.assigned_to == "someone_else":
        return False, "Task is explicitly assigned to someone else"
    
    if item.action == "none":
        return False, "No actionable deadline in message"

    return True, "Task is relevant to user"
