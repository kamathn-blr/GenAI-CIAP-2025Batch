from fastapi import APIRouter, Request, HTTPException, Depends
from sqlalchemy.orm import Session

from app.models.database import get_db
from app.models.entities import User, ConnectorModel
from app.connectors import get_connector
from app.connectors.telegram_commands import handle_telegram_update, resolve_telegram_update_user
from app.pipeline.queue import enqueue_message, process_queued_jobs
from app.core.security import decrypt_token
from app.core.config import settings

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])


@router.post("/{connector_type}")
async def handle_connector_webhook(
    connector_type: str,
    request: Request,
    db: Session = Depends(get_db)
):
    """Inbound webhook entry point for all connectors (PDF Section 7 & 15)."""
    headers = dict(request.headers)
    try:
        payload = await request.json()
    except Exception:
        payload = {}

    # Slack URL Verification challenge (real Slack Events API requirement)
    if connector_type == "slack" and payload.get("type") == "url_verification":
        return {"challenge": payload.get("challenge", "")}

    user = db.query(User).filter_by(id="default-user").first()
    if not user:
        raise HTTPException(status_code=404, detail="Default user not found")

    connector = get_connector(connector_type)
    events = connector.handle_webhook(payload, headers)

    # Resolve Telegram bot token if applicable
    bot_token = settings.TELEGRAM_BOT_TOKEN
    if connector_type == "telegram":
        conn = db.query(ConnectorModel).filter_by(user_id=user.id, type="telegram", status="active").first()
        if conn and conn.encrypted_tokens:
            bot_token = decrypt_token(conn.encrypted_tokens) or bot_token

    enqueued_ids = []
    commands_handled = 0

    for raw_event in events:
        target_user = user
        if connector_type == "telegram":
            target_user = resolve_telegram_update_user(db, raw_event, user)
            if handle_telegram_update(db, raw_event, target_user, bot_token):
                commands_handled += 1
                continue

        unified_msg = connector.to_unified(raw_event, user_id=target_user.id)
        job = enqueue_message(db, unified_msg)
        if job:
            enqueued_ids.append(job.id)

    # Process immediately in-process or let background worker handle retries
    processed_now = process_queued_jobs(db, batch_size=len(enqueued_ids) or 1)

    return {
        "status": "ok",
        "enqueued_jobs": enqueued_ids,
        "commands_handled": commands_handled,
        "processed_now": processed_now
    }
