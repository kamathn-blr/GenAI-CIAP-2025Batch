from abc import ABC, abstractmethod
from typing import Dict, Any, List

class AIProvider(ABC):
    @abstractmethod
    def extract_task(self, text: str, reference_date: str) -> Dict[str, Any]:
        """Extract structured task fields from natural language text."""
        pass

    @abstractmethod
    def recommend_priority(self, task_data: Dict[str, Any], baseline_urgency: str) -> Dict[str, Any]:
        """Recommend priority level and explanation based on deadline, duration and baseline urgency."""
        pass

    @abstractmethod
    def breakdown_assignment(self, assignment_data: Dict[str, Any]) -> List[str]:
        """Break down a large assignment into 5-8 actionable subtasks."""
        pass

    @abstractmethod
    def generate_study_plan(self, planner_input: Dict[str, Any], context_items: Dict[str, Any]) -> Dict[str, Any]:
        """Generate structured weekly/daily study schedule based on user availability and pending workload."""
        pass

    @abstractmethod
    def generate_daily_summary(self, summary_context: Dict[str, Any]) -> Dict[str, Any]:
        """Generate high-impact daily productivity summary and recommendations."""
        pass

    @abstractmethod
    def chat(self, history: List[Dict[str, str]], user_message: str, db_context: Dict[str, Any]) -> str:
        """Conversational productivity assistant grounded in actual user database context."""
        pass
