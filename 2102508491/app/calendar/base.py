from abc import ABC, abstractmethod
from typing import Optional, List, Dict, Any
from app.models.entities import TaskModel

class CalendarProvider(ABC):
    @abstractmethod
    def create_event(self, task: TaskModel, creds: Optional[str] = None) -> str:
        """Create calendar event and return external event_id."""
        pass

    @abstractmethod
    def update_event(self, event_id: str, task: TaskModel, creds: Optional[str] = None) -> bool:
        """Update existing calendar event."""
        pass

    @abstractmethod
    def delete_event(self, event_id: str, creds: Optional[str] = None) -> bool:
        """Delete calendar event."""
        pass
