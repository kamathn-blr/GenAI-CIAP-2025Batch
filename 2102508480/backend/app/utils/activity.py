from typing import Optional
from sqlalchemy.orm import Session

from app.models.collaboration import ActivityLog


def log_activity(
    db: Session,
    *,
    actor_id: str,
    action: str,
    entity_type: str,
    description: str,
    entity_id: Optional[str] = None,
    project_id: Optional[str] = None,
    team_id: Optional[str] = None,
) -> ActivityLog:
    entry = ActivityLog(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        project_id=project_id,
        team_id=team_id,
        description=description,
    )
    db.add(entry)
    return entry
