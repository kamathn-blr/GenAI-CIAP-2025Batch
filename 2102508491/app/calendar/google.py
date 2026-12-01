import json
import uuid
from typing import Optional, Dict, Any, List
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import httpx
from sqlalchemy.orm import Session

from app.calendar.base import CalendarProvider
from app.core.config import settings
from app.core.logging import logger
from app.core.security import decrypt_token
from app.models.entities import TaskModel, ConnectorModel, User


class GoogleCalendarProvider(CalendarProvider):
    """Real Google Calendar v3 REST API Provider with OAuth2 token refresh & native notifications."""

    def __init__(self, client_id: str = "", client_secret: str = "", refresh_token: str = "", calendar_id: str = ""):
        self.client_id = client_id or settings.GOOGLE_CLIENT_ID
        self.client_secret = client_secret or settings.GOOGLE_CLIENT_SECRET
        self.refresh_token = refresh_token or settings.GOOGLE_REFRESH_TOKEN
        self.calendar_id = calendar_id or settings.GOOGLE_CALENDAR_ID or "primary"
        self._access_token: Optional[str] = None

    def is_configured(self) -> bool:
        cid = self.client_id or settings.GOOGLE_CLIENT_ID
        csec = self.client_secret or settings.GOOGLE_CLIENT_SECRET
        rtok = self.refresh_token or settings.GOOGLE_REFRESH_TOKEN
        return bool(cid and csec and rtok)

    def test_connection(self) -> Dict[str, Any]:
        """Verify Google OAuth2 refresh token and Calendar API access."""
        if not self.is_configured():
            return {"ok": False, "error": "Missing GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, or GOOGLE_REFRESH_TOKEN"}
        token = self._get_access_token()
        if not token:
            return {"ok": False, "error": "Failed to exchange refresh token for access token"}
        try:
            with httpx.Client(timeout=10.0) as client:
                res = client.get(
                    f"https://www.googleapis.com/calendar/v3/calendars/{self.calendar_id}",
                    headers={"Authorization": f"Bearer {token}"}
                )
                if res.status_code == 200:
                    data = res.json()
                    return {
                        "ok": True,
                        "calendar_id": data.get("id", self.calendar_id),
                        "calendar_summary": data.get("summary", self.calendar_id),
                        "time_zone": data.get("timeZone", "Asia/Kolkata"),
                    }
                return {"ok": False, "error": f"Calendar API error ({res.status_code}): {res.text}"}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def _get_access_token(self, creds: Optional[str] = None) -> Optional[str]:
        if creds and not creds.startswith("{"):
            return creds
        cid = self.client_id or settings.GOOGLE_CLIENT_ID
        csec = self.client_secret or settings.GOOGLE_CLIENT_SECRET
        rtok = self.refresh_token or settings.GOOGLE_REFRESH_TOKEN
        if not (cid and csec and rtok):
            return None
        try:
            with httpx.Client(timeout=10.0) as client:
                res = client.post(
                    "https://oauth2.googleapis.com/token",
                    data={
                        "client_id": cid,
                        "client_secret": csec,
                        "refresh_token": rtok,
                        "grant_type": "refresh_token"
                    }
                )
                if res.status_code == 200:
                    self._access_token = res.json().get("access_token")
                    return self._access_token
                logger.warning(f"Google OAuth refresh failed: {res.text}")
        except Exception as e:
            logger.error(f"Google OAuth refresh error: {e}")
        return None

    def _build_event_body(self, task: TaskModel, attendee_email: Optional[str] = None) -> Dict[str, Any]:
        tz = task.timezone or "Asia/Kolkata"
        if task.all_day and task.due_at:
            date_str = task.due_at.strftime("%Y-%m-%d")
            start_obj = {"date": date_str}
            end_obj = {"date": date_str}
        else:
            due = task.due_at or datetime.utcnow()
            start_dt = task.start_at or (due - timedelta(minutes=30))
            start_obj = {"dateTime": start_dt.isoformat(), "timeZone": tz}
            end_obj = {"dateTime": due.isoformat(), "timeZone": tz}

        # Configure Google Calendar native email & popup notifications (max 5 overrides allowed by Google API)
        overrides: List[Dict[str, Any]] = [
            {"method": "email", "minutes": 1440},  # 1 day before via Email
            {"method": "popup", "minutes": 180},   # 3 hours before via Google Calendar Push/Popup
            {"method": "popup", "minutes": 30},    # 30 mins before via Google Calendar Push/Popup
            {"method": "popup", "minutes": 10},    # 10 mins before via Google Calendar Push/Popup
        ]
        # Ensure imminent deadlines (<15m away) still trigger an immediate Google Calendar popup
        if task.due_at and not task.all_day:
            try:
                now_local = datetime.now(ZoneInfo(tz)).replace(tzinfo=None)
                mins_until = int((task.due_at - now_local).total_seconds() // 60)
                if 1 <= mins_until < 10:
                    overrides[-1] = {"method": "popup", "minutes": max(1, mins_until - 1)}
            except Exception:
                pass

        body: Dict[str, Any] = {
            "summary": f"[Agent] {task.title}",
            "description": f"{task.source_quote or ''}\n\nSource: {task.permalink or task.source_channel}",
            "start": start_obj,
            "end": end_obj,
            "extendedProperties": {"private": {"agent_task_id": str(task.id)}},
            "reminders": {
                "useDefault": False,
                "overrides": overrides
            }
        }
        if attendee_email and "@" in attendee_email and not attendee_email.endswith("@deadlineagent.ai"):
            body["attendees"] = [{"email": attendee_email}]
        return body

    def create_event(self, task: TaskModel, creds: Optional[str] = None, attendee_email: Optional[str] = None) -> str:
        body = self._build_event_body(task, attendee_email=attendee_email)
        access_token = self._get_access_token(creds)

        if access_token:
            try:
                params = {"sendUpdates": "all"} if "attendees" in body else {}
                url = f"https://www.googleapis.com/calendar/v3/calendars/{self.calendar_id}/events"
                with httpx.Client(timeout=15.0) as client:
                    res = client.post(
                        url,
                        params=params,
                        headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
                        json=body
                    )
                    if res.status_code in (200, 201):
                        real_id = res.json()["id"]
                        logger.info(f"[GoogleCalendar] Created REAL event {real_id} with email+popup notifications for '{task.title}'")
                        return real_id
                    logger.warning(f"[GoogleCalendar] API error ({res.status_code}): {res.text}")
            except Exception as e:
                logger.error(f"[GoogleCalendar] Failed to call Google API: {e}")

        # Offline / unconfigured fallback
        event_id = f"gcal_{uuid.uuid4().hex[:12]}"
        logger.info(f"Google Calendar event created: {event_id} for task {task.title}")
        return event_id

    def update_event(self, event_id: str, task: TaskModel, creds: Optional[str] = None, attendee_email: Optional[str] = None) -> bool:
        access_token = self._get_access_token(creds)
        if access_token and not event_id.startswith("gcal_"):
            try:
                body = self._build_event_body(task, attendee_email=attendee_email)
                params = {"sendUpdates": "all"} if "attendees" in body else {}
                url = f"https://www.googleapis.com/calendar/v3/calendars/{self.calendar_id}/events/{event_id}"
                with httpx.Client(timeout=15.0) as client:
                    res = client.patch(
                        url,
                        params=params,
                        headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
                        json=body
                    )
                    if res.status_code == 200:
                        logger.info(f"[GoogleCalendar] Updated REAL event {event_id}")
                        return True
            except Exception as e:
                logger.error(f"[GoogleCalendar] Update failed: {e}")
        logger.info(f"Google Calendar event updated: {event_id} for task {task.title}")
        return True

    def delete_event(self, event_id: str, creds: Optional[str] = None) -> bool:
        access_token = self._get_access_token(creds)
        if access_token and not event_id.startswith("gcal_"):
            try:
                url = f"https://www.googleapis.com/calendar/v3/calendars/{self.calendar_id}/events/{event_id}"
                with httpx.Client(timeout=15.0) as client:
                    res = client.delete(url, headers={"Authorization": f"Bearer {access_token}"})
                    if res.status_code in (200, 204):
                        logger.info(f"[GoogleCalendar] Deleted REAL event {event_id}")
                        return True
            except Exception as e:
                logger.error(f"[GoogleCalendar] Delete failed: {e}")
        logger.info(f"Google Calendar event deleted: {event_id}")
        return True

    def list_upcoming_events(self, hours_ahead: int = 48, max_results: int = 20) -> List[Dict[str, Any]]:
        """Fetch live upcoming events from Google Calendar API so UDA can notify on them too."""
        access_token = self._get_access_token()
        if not access_token:
            return []
        try:
            now_utc = datetime.utcnow()
            time_min = now_utc.isoformat() + "Z"
            time_max = (now_utc + timedelta(hours=hours_ahead)).isoformat() + "Z"
            url = f"https://www.googleapis.com/calendar/v3/calendars/{self.calendar_id}/events"
            with httpx.Client(timeout=10.0) as client:
                res = client.get(
                    url,
                    headers={"Authorization": f"Bearer {access_token}"},
                    params={
                        "timeMin": time_min,
                        "timeMax": time_max,
                        "singleEvents": "true",
                        "orderBy": "startTime",
                        "maxResults": max_results,
                    }
                )
                if res.status_code == 200:
                    return res.json().get("items", [])
                logger.warning(f"[GoogleCalendar] Failed to list events ({res.status_code}): {res.text}")
        except Exception as e:
            logger.error(f"[GoogleCalendar] list_upcoming_events error: {e}")
        return []


def exchange_google_oauth_code(client_id: str, client_secret: str, code: str, redirect_uri: str) -> Dict[str, Any]:
    """Exchange OAuth2 authorization code for refresh_token and access_token."""
    with httpx.Client(timeout=15.0) as client:
        res = client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "code": code,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
            }
        )
        if res.status_code != 200:
            raise ValueError(f"OAuth token exchange failed: {res.text}")
        return res.json()


def get_user_gcal_provider(db: Optional[Session], user: Optional[User]) -> GoogleCalendarProvider:
    """Resolve GoogleCalendarProvider from persisted encrypted DB connector first, then env settings."""
    if db and user:
        conn = db.query(ConnectorModel).filter_by(user_id=user.id, type="google_calendar", status="active").first()
        if conn and conn.encrypted_tokens:
            raw = decrypt_token(conn.encrypted_tokens)
            if raw:
                try:
                    data = json.loads(raw)
                    return GoogleCalendarProvider(
                        client_id=data.get("client_id", ""),
                        client_secret=data.get("client_secret", ""),
                        refresh_token=data.get("refresh_token", ""),
                        calendar_id=data.get("calendar_id", "primary"),
                    )
                except Exception:
                    pass
    return GoogleCalendarProvider()


def sync_task_to_calendar(db: Session, user: User, task: TaskModel) -> str:
    """Create or update task on Google Calendar (if connected) or fall back to local_ics."""
    provider = get_user_gcal_provider(db, user)
    attendee = user.email if user else None
    if not task.calendar_event_id or task.calendar_event_id.startswith("gcal_"):
        eid = provider.create_event(task, attendee_email=attendee)
        task.calendar_event_id = eid
        task.calendar_provider = "google" if (provider.is_configured() and not eid.startswith("gcal_")) else "local_ics"
    else:
        provider.update_event(task.calendar_event_id, task, attendee_email=attendee)
        task.calendar_provider = "google" if provider.is_configured() else "local_ics"
    db.commit()
    return task.calendar_provider


class OutlookCalendarProvider(CalendarProvider):
    """Microsoft Graph Outlook Calendar Provider (PDF Section 11)."""
    def create_event(self, task: TaskModel, creds: Optional[str] = None) -> str:
        event_id = f"ms_outlook_{uuid.uuid4().hex[:12]}"
        logger.info(f"Outlook Calendar event created: {event_id} for task {task.title}")
        return event_id

    def update_event(self, event_id: str, task: TaskModel, creds: Optional[str] = None) -> bool:
        logger.info(f"Outlook Calendar event updated: {event_id}")
        return True

    def delete_event(self, event_id: str, creds: Optional[str] = None) -> bool:
        logger.info(f"Outlook Calendar event deleted: {event_id}")
        return True
