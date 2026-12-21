import uuid
from datetime import datetime, timedelta, time
from typing import List, Optional
from zoneinfo import ZoneInfo
from sqlalchemy.orm import Session
from app.models.entities import TaskModel, ReminderModel, User

# Default escalating ladder (PDF Section 12.2 & 24.5)
DEFAULT_LADDER = [
    timedelta(days=3),      # 3 days: Early heads-up
    timedelta(days=1),      # 1 day: Prepare and finish
    timedelta(hours=3),     # 3 hours: Final push
    timedelta(minutes=30)   # 30 minutes: Last call
]

def is_in_quiet_hours(dt: datetime, quiet_start_str: str = "22:00", quiet_end_str: str = "08:00") -> bool:
    """Check if a datetime falls within the user's quiet hours."""
    try:
        sh, sm = map(int, quiet_start_str.split(":"))
        eh, em = map(int, quiet_end_str.split(":"))
        start_t = time(sh, sm)
        end_t = time(eh, em)
        cur_t = dt.time()

        if start_t > end_t:  # Over midnight (e.g. 22:00 to 08:00)
            return cur_t >= start_t or cur_t < end_t
        else:
            return start_t <= cur_t < end_t
    except Exception:
        return False

def adjust_for_quiet_hours(fire_at: datetime, quiet_start: str, quiet_end: str, task_due_at: Optional[datetime]) -> datetime:
    """
    Respect quiet hours; shift reminders to the nearest allowed time unless deadline is imminent (< 2 hours).
    """
    if task_due_at and (task_due_at - fire_at) < timedelta(hours=2):
        return fire_at  # Imminent deadline: do not delay

    if is_in_quiet_hours(fire_at, quiet_start, quiet_end):
        try:
            eh, em = map(int, quiet_end.split(":"))
            # Shift to morning wake-up time
            shifted = fire_at.replace(hour=eh, minute=em, second=0)
            if shifted <= fire_at:
                shifted += timedelta(days=1)
            return shifted
        except Exception:
            return fire_at
    return fire_at

def schedule_reminders_for_task(
    db: Session,
    task: TaskModel,
    user: Optional[User] = None,
    channel: str = "telegram"
) -> List[ReminderModel]:
    """
    Populate database reminder records for task based on reminder ladder (PDF Section 12.2).
    """
    if not task.due_at:
        return []

    tz_name = (user.timezone if user and user.timezone else None) or task.timezone or "Asia/Kolkata"
    try:
        now = datetime.now(ZoneInfo(tz_name)).replace(tzinfo=None)
    except Exception:
        now = datetime.now()
    created_reminders = []
    quiet_start = user.quiet_hours_start if user else "22:00"
    quiet_end = user.quiet_hours_end if user else "08:00"

    # Adapt ladder for short-term tasks
    time_until_due = task.due_at - now
    if time_until_due <= timedelta(hours=0):
        return []

    # Check if due in < 30 mins: skip DB reminder (queue.py sends immediate alert directly)
    # Only schedule the overdue +1h nudge so user still gets a follow-up.
    if time_until_due < timedelta(minutes=30):
        overdue_fire_at = task.due_at + timedelta(hours=1)
        overdue_r = ReminderModel(
            id=str(uuid.uuid4()),
            task_id=task.id,
            fire_at=overdue_fire_at,
            channel=channel,
            status="pending",
            attempt=0
        )
        db.add(overdue_r)
        created_reminders.append(overdue_r)
        db.commit()
        return created_reminders

    for offset in DEFAULT_LADDER:
        fire_at = task.due_at - offset
        if fire_at > now:
            adjusted_fire_at = adjust_for_quiet_hours(fire_at, quiet_start, quiet_end, task.due_at)
            r = ReminderModel(
                id=str(uuid.uuid4()),
                task_id=task.id,
                fire_at=adjusted_fire_at,
                channel=channel,
                status="pending",
                attempt=0
            )
            db.add(r)
            created_reminders.append(r)

    # Overdue nudge (PDF Section 12.2: after deadline if not done, ask: done, extend, or drop?)
    overdue_fire_at = task.due_at + timedelta(hours=1)
    overdue_r = ReminderModel(
        id=str(uuid.uuid4()),
        task_id=task.id,
        fire_at=overdue_fire_at,
        channel=channel,
        status="pending",
        attempt=0
    )
    db.add(overdue_r)
    created_reminders.append(overdue_r)

    db.commit()
    return created_reminders
