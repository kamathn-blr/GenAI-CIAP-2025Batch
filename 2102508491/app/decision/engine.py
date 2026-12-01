import json
import uuid
from datetime import datetime, timedelta
from typing import List, Optional, Tuple
from sqlalchemy.orm import Session

from app.core.logging import logger
from app.models.entities import (
    User, TaskModel, TaskHistory, TaskSource, PendingConfirmation, AuditLog
)
from app.models.schemas import ExtractedItem, DecisionResult, UnifiedMessage
from app.decision.dedupe import compute_dedupe_hash, find_duplicate_task
from app.decision.relevance import check_relevance
from app.decision.conflicts import detect_calendar_conflicts
from app.decision.policy import evaluate_confidence_policy

class DecisionEngine:
    """
    Deterministic Decision Engine (PDF Section 10).
    The LLM proposes; deterministic code decides.
    """

    def process_item(
        self,
        db: Session,
        item: ExtractedItem,
        msg: UnifiedMessage,
        user: User
    ) -> DecisionResult:
        channel_id = msg.channel.id if msg.channel else "default"
        channel_name = msg.channel.name if msg.channel else "Direct"

        # 1. Check relevance
        is_relevant, relevance_reason = check_relevance(item, user)
        if not is_relevant:
            self._log_audit(db, user.id, "item_ignored", {
                "reason": relevance_reason,
                "title": item.title,
                "source_quote": item.source_quote
            })
            return DecisionResult(
                action="ignore",
                reason=relevance_reason,
                item=item
            )

        # Parse due datetime
        due_at: Optional[datetime] = None
        if item.due_datetime:
            try:
                due_at = datetime.fromisoformat(item.due_datetime)
            except Exception:
                due_at = None

        # 1b. Validate date is not already expired (PDF Section 10.1)
        # If a specific time was given (not all_day), ANY past time (even 5 mins ago today) is already over!
        # If all_day, allow today's date until 24h past.
        # Applies to ALL actions (create, update, cancel) — never accept a past deadline.
        # CRITICAL: Always evaluate in user's local timezone (e.g. Asia/Kolkata), NOT the server's UTC clock!
        if due_at:
            from zoneinfo import ZoneInfo
            tz_str = (user.timezone if user and user.timezone else None) or "Asia/Kolkata"
            try:
                user_tz = ZoneInfo(tz_str)
            except Exception:
                user_tz = ZoneInfo("Asia/Kolkata")

            now_user = datetime.now(user_tz).replace(tzinfo=None)

            if due_at.tzinfo is not None:
                due_user = due_at.astimezone(user_tz).replace(tzinfo=None)
            else:
                due_user = due_at

            cutoff = (now_user - timedelta(hours=24)) if item.all_day else now_user
            if due_user < cutoff:
                expired_reason = f"Deadline already passed (expired on {due_user.strftime('%a, %d %b %Y %I:%M %p')})"
                self._log_audit(db, user.id, "item_expired_skipped", {
                    "reason": expired_reason,
                    "title": item.title,
                    "due_at": due_user.isoformat(),
                    "source_quote": item.source_quote
                })
                return DecisionResult(
                    action="ignore",
                    reason=expired_reason,
                    item=item
                )

        # 2. Fetch user's existing tasks for deduplication and conflict checking
        existing_tasks = (
            db.query(TaskModel)
            .filter(TaskModel.user_id == user.id)
            .all()
        )

        # 3. Deduplication and matching
        duplicate_task = find_duplicate_task(existing_tasks, item, channel_id)
        is_duplicate = duplicate_task is not None
        dedupe_hash = compute_dedupe_hash(channel_id, item.title, item.due_datetime)

        target_task_id = item.matches_existing_task_id
        if not target_task_id and duplicate_task:
            target_task_id = duplicate_task.id

        # 4. Conflict detection
        has_conflict, conflict_details = detect_calendar_conflicts(existing_tasks, due_at)

        # 5. Evaluate policy
        action, action_reason = evaluate_confidence_policy(item, user, is_duplicate=is_duplicate)

        # 6. Apply Decision / Persistence
        if action == "auto_add":
            task = self._create_task(db, item, msg, user, due_at, dedupe_hash, channel_name)
            self._log_audit(db, user.id, "task_auto_added", {
                "task_id": task.id,
                "title": task.title,
                "due_at": task.due_at.isoformat() if task.due_at else None,
                "confidence": task.confidence
            })
            return DecisionResult(
                action="auto_add",
                reason=action_reason,
                item=item,
                target_task_id=task.id,
                conflict_detected=has_conflict,
                conflict_details=conflict_details,
                dedupe_hash=dedupe_hash
            )

        elif action == "update_existing" and target_task_id:
            updated_task = self._update_task(db, target_task_id, item, msg, due_at)
            self._log_audit(db, user.id, "task_updated", {
                "task_id": target_task_id,
                "title": item.title,
                "new_due_at": due_at.isoformat() if due_at else None
            })
            return DecisionResult(
                action="update_existing",
                reason=action_reason,
                item=item,
                target_task_id=target_task_id,
                conflict_detected=has_conflict,
                conflict_details=conflict_details,
                dedupe_hash=dedupe_hash
            )

        elif action == "cancel_existing" and target_task_id:
            self._cancel_task(db, target_task_id, item, msg)
            self._log_audit(db, user.id, "task_cancelled", {
                "task_id": target_task_id,
                "reason": item.description or item.source_quote
            })
            return DecisionResult(
                action="cancel_existing",
                reason=action_reason,
                item=item,
                target_task_id=target_task_id
            )

        elif action == "ask_user":
            confirmation = self._create_pending_confirmation(db, item, user)
            self._log_audit(db, user.id, "confirmation_requested", {
                "confirmation_id": confirmation.id,
                "title": item.title,
                "confidence": item.confidence,
                "ambiguities": item.ambiguities
            })
            return DecisionResult(
                action="ask_user",
                reason=action_reason,
                item=item,
                target_task_id=confirmation.id,
                conflict_detected=has_conflict,
                conflict_details=conflict_details,
                dedupe_hash=dedupe_hash
            )

        else:  # log_only
            self._log_audit(db, user.id, "item_logged_only", {
                "title": item.title,
                "reason": action_reason,
                "confidence": item.confidence
            })
            return DecisionResult(
                action="log_only",
                reason=action_reason,
                item=item,
                conflict_detected=has_conflict,
                conflict_details=conflict_details
            )

    def _create_task(
        self,
        db: Session,
        item: ExtractedItem,
        msg: UnifiedMessage,
        user: User,
        due_at: Optional[datetime],
        dedupe_hash: str,
        channel_name: str
    ) -> TaskModel:
        task = TaskModel(
            id=str(uuid.uuid4()),
            user_id=user.id,
            title=item.title,
            description=item.description or "",
            type=item.type,
            due_at=due_at.replace(tzinfo=None) if due_at else None,
            all_day=item.all_day,
            timezone=item.timezone or user.timezone,
            status="open",
            priority="high" if item.type == "exam" else "medium",
            confidence=item.confidence,
            assigned_to=item.assigned_to,
            calendar_provider="none",
            source_message_id=msg.id,
            source_channel=channel_name,
            source_quote=item.source_quote,
            permalink=msg.permalink,
            dedupe_hash=dedupe_hash,
            version=1
        )
        db.add(task)
        db.flush()

        # Task history
        history = TaskHistory(
            task_id=task.id,
            change="created",
            old_value=None,
            new_value=json.dumps({"title": task.title, "due_at": str(task.due_at)}),
            by="agent"
        )
        db.add(history)

        # Task source link
        source_link = TaskSource(task_id=task.id, message_id=msg.id)
        db.add(source_link)
        db.commit()
        return task

    def _update_task(
        self,
        db: Session,
        task_id: str,
        item: ExtractedItem,
        msg: UnifiedMessage,
        new_due_at: Optional[datetime]
    ) -> Optional[TaskModel]:
        task = db.query(TaskModel).filter(TaskModel.id == task_id).first()
        if not task:
            return None

        old_val = json.dumps({"title": task.title, "due_at": str(task.due_at)})
        
        if new_due_at:
            task.due_at = new_due_at.replace(tzinfo=None)
        if item.title and item.title != "Extended / Rescheduled Item":
            task.title = item.title
        if item.description:
            task.description = f"{task.description}\nUpdate: {item.description}".strip()
        
        task.source_quote = f"{task.source_quote}\nLatest update: {item.source_quote}".strip()
        task.version += 1
        task.updated_at = datetime.utcnow()

        history = TaskHistory(
            task_id=task.id,
            change="rescheduled",
            old_value=old_val,
            new_value=json.dumps({"title": task.title, "due_at": str(task.due_at)}),
            by="agent"
        )
        db.add(history)

        source_link = TaskSource(task_id=task.id, message_id=msg.id)
        db.add(source_link)
        db.commit()
        return task

    def _cancel_task(
        self,
        db: Session,
        task_id: str,
        item: ExtractedItem,
        msg: UnifiedMessage
    ):
        task = db.query(TaskModel).filter(TaskModel.id == task_id).first()
        if not task:
            return
        
        task.status = "cancelled"
        task.updated_at = datetime.utcnow()
        history = TaskHistory(
            task_id=task.id,
            change="cancelled",
            old_value="open",
            new_value="cancelled",
            by="agent"
        )
        db.add(history)
        db.commit()

    def _create_pending_confirmation(
        self,
        db: Session,
        item: ExtractedItem,
        user: User
    ) -> PendingConfirmation:
        conf = PendingConfirmation(
            id=str(uuid.uuid4()),
            user_id=user.id,
            task_draft_json=json.dumps(item.model_dump()),
            status="pending",
            expires_at=datetime.utcnow() + timedelta(days=7)
        )
        db.add(conf)
        db.commit()
        return conf

    def _log_audit(self, db: Session, user_id: str, event: str, details: dict):
        try:
            audit = AuditLog(
                id=str(uuid.uuid4()),
                user_id=user_id,
                event=event,
                details_json=json.dumps(details),
                ts=datetime.utcnow()
            )
            db.add(audit)
            db.commit()
        except Exception as e:
            logger.warning(f"Failed to write audit log: {e}")
