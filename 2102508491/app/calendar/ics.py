from datetime import datetime, timedelta
from typing import List, Optional
from app.calendar.base import CalendarProvider
from app.models.entities import TaskModel

class ICSCalendarProvider(CalendarProvider):
    """
    RFC 5545 iCalendar Provider (PDF Section 11 & 16).
    Generates downloadable .ics feeds compatible with Apple Calendar, Google Calendar, Outlook.
    """
    def create_event(self, task: TaskModel, creds: Optional[str] = None) -> str:
        return f"ics_feed_{task.id}"

    def update_event(self, event_id: str, task: TaskModel, creds: Optional[str] = None) -> bool:
        return True

    def delete_event(self, event_id: str, creds: Optional[str] = None) -> bool:
        return True

    def generate_calendar_feed(self, tasks: List[TaskModel]) -> str:
        """Export all open tasks as a valid iCalendar VCALENDAR feed."""
        lines = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//Universal Deadline Agent//EN",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            "X-WR-CALNAME:Deadlines (AI)"
        ]

        for t in tasks:
            if not t.due_at or t.status != "open":
                continue

            dtstart = (t.due_at - timedelta(minutes=30)).strftime("%Y%m%dT%H%M%SZ")
            dtend = t.due_at.strftime("%Y%m%dT%H%M%SZ")
            created = (t.created_at or datetime.utcnow()).strftime("%Y%m%dT%H%M%SZ")

            lines.extend([
                "BEGIN:VEVENT",
                f"UID:task-{t.id}@deadlineagent.ai",
                f"DTSTAMP:{created}",
                f"DTSTART:{dtstart}",
                f"DTEND:{dtend}",
                f"SUMMARY:[Agent] {t.title}",
                f"DESCRIPTION:{t.source_quote}\\nSource: {t.permalink or t.source_channel}",
                f"STATUS:CONFIRMED",
                "BEGIN:VALARM",
                "TRIGGER:-PT30M",
                "ACTION:DISPLAY",
                f"DESCRIPTION:Deadline Reminder: {t.title}",
                "END:VALARM",
                "END:VEVENT"
            ])

        lines.append("END:VCALENDAR")
        return "\r\n".join(lines)
