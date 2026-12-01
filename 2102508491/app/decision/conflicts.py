from typing import Optional, List, Tuple
from datetime import datetime, timedelta
from app.models.entities import TaskModel
from app.models.schemas import ExtractedItem

def detect_calendar_conflicts(
    existing_tasks: List[TaskModel],
    due_datetime: Optional[datetime],
    tolerance_minutes: int = 30
) -> Tuple[bool, Optional[str]]:
    """
    Check if a proposed task or meeting conflicts with an existing item on the calendar (PDF Section 10.1 & F12).
    """
    if not due_datetime:
        return False, None

    naive_due = due_datetime.replace(tzinfo=None)

    for task in existing_tasks:
        if task.status != "open" or not task.due_at:
            continue
        
        task_due = task.due_at.replace(tzinfo=None)
        diff_minutes = abs((naive_due - task_due).total_seconds()) / 60.0

        if diff_minutes <= tolerance_minutes:
            conflict_msg = (
                f"Conflicts with '{task.title}' scheduled at {task.due_at.strftime('%Y-%m-%d %H:%M')}"
            )
            return True, conflict_msg

    return False, None
