from abc import ABC, abstractmethod
from typing import Dict, Any, List, Optional
from app.models.schemas import UnifiedMessage

class BaseConnector(ABC):
    type: str

    @abstractmethod
    def to_unified(self, raw: Dict[str, Any], user_id: str = "default-user") -> UnifiedMessage:
        """Convert connector-specific raw payload into a standard UnifiedMessage (PDF Section 5.1)."""
        pass

    @abstractmethod
    def handle_webhook(self, payload: Dict[str, Any], headers: Optional[Dict[str, str]] = None) -> List[Dict[str, Any]]:
        """Validate signature and extract raw message events."""
        pass

    def health_check(self) -> Dict[str, Any]:
        """Health status check for connector."""
        return {"type": self.type, "status": "healthy"}
