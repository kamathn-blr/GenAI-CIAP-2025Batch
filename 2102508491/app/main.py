import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.logging import logger
from app.core.security import decrypt_token
from app.models.database import init_db, SessionLocal
from app.api.routes import router as api_router
from app.api.webhooks import router as webhooks_router
from app.reminders.scheduler import ReminderScheduler
from app.pipeline.queue import enqueue_message, process_queued_jobs

scheduler = ReminderScheduler()


async def background_reminder_worker():
    """Background task polling for due reminders every 10 seconds & Google Calendar notifications every 60s."""
    tick = 0
    while True:
        try:
            db = SessionLocal()
            try:
                scheduler.poll_and_dispatch_due_reminders(db)
                if tick % 6 == 0:
                    scheduler.poll_google_calendar_notifications(db)
            finally:
                db.close()
        except Exception as e:
            logger.error(f"Error in background reminder worker: {e}")
        tick += 1
        await asyncio.sleep(10)


async def background_queue_worker():
    """Background worker draining durable job queue with retries & DLQ (PDF Section 7)."""
    while True:
        try:
            db = SessionLocal()
            try:
                process_queued_jobs(db, batch_size=10)
            finally:
                db.close()
        except Exception as e:
            logger.error(f"Error in background queue worker: {e}")
        await asyncio.sleep(2)


async def background_telegram_polling_worker():
    """Poll all configured Telegram bot tokens and route updates per linked user chat_id."""
    offsets: dict[str, int | None] = {}
    from app.connectors.telegram import TelegramConnector
    from app.connectors.telegram_commands import handle_telegram_update, resolve_telegram_update_user
    from app.models.entities import User, ConnectorModel

    tc = TelegramConnector()

    while True:
        try:
            db = SessionLocal()
            try:
                default_user = db.query(User).filter_by(id="default-user").first()
                token_owners: dict[str, User] = {}

                for conn in db.query(ConnectorModel).filter_by(type="telegram", status="active").all():
                    tok = decrypt_token(conn.encrypted_tokens) if conn.encrypted_tokens else ""
                    if tok and tok not in token_owners:
                        owner = db.query(User).filter_by(id=conn.user_id).first() or default_user
                        if owner:
                            token_owners[tok] = owner

                if settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_BOT_TOKEN not in token_owners and default_user:
                    token_owners[settings.TELEGRAM_BOT_TOKEN] = default_user

                for token, fallback_owner in token_owners.items():
                    updates, next_offset = tc.poll(token, offsets.get(token))
                    offsets[token] = next_offset
                    for upd in updates:
                        target_user = resolve_telegram_update_user(db, upd, fallback_owner)
                        if handle_telegram_update(db, upd, target_user, token):
                            continue
                        unified_msg = tc.to_unified(upd, user_id=target_user.id)
                        enqueue_message(db, unified_msg)
            finally:
                db.close()
        except Exception as e:
            logger.debug(f"Telegram polling check: {e}")
        await asyncio.sleep(4)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing Universal Deadline Agent database...")
    init_db()

    reminder_task = asyncio.create_task(background_reminder_worker())
    queue_task = asyncio.create_task(background_queue_worker())
    telegram_task = asyncio.create_task(background_telegram_polling_worker())
    logger.info("Universal Deadline Agent started successfully (Telegram-only autonomous mode).")

    yield

    reminder_task.cancel()
    queue_task.cancel()
    telegram_task.cancel()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.VERSION,
    description="AI Agent that reads messages/files, extracts deadlines, syncs calendar, and manages escalating reminders.",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)
app.include_router(webhooks_router)


@app.get("/go/telegram")
def redirect_to_telegram_bot(request: Request):
    """Redirect directly to the Telegram bot with a 1-click account-link deep link if authenticated."""
    from app.connectors.telegram import TelegramConnector
    from app.models.entities import ConnectorModel, User
    from app.core.security import verify_session_token, create_telegram_link_code

    db = SessionLocal()
    try:
        tok_cookie = request.cookies.get("uda_session")
        auth_h = request.headers.get("authorization") or ""
        raw_tok = auth_h.split(" ", 1)[1].strip() if auth_h.lower().startswith("bearer ") else tok_cookie
        user = None
        if raw_tok:
            payload = verify_session_token(raw_tok)
            if payload and payload.get("uid"):
                user = db.query(User).filter_by(id=payload["uid"]).first()

        conn = db.query(ConnectorModel).filter_by(user_id=user.id, type="telegram", status="active").first() if user else None
        if not conn:
            conn = db.query(ConnectorModel).filter_by(type="telegram", status="active").first()
        bot_token = decrypt_token(conn.encrypted_tokens) if (conn and conn.encrypted_tokens) else settings.TELEGRAM_BOT_TOKEN
        if not bot_token:
            return RedirectResponse(url="/#connectors")
        info = TelegramConnector().test_connection(bot_token)
        bot_username = info.get("bot_username") if info.get("ok") else None
        if not bot_username:
            return RedirectResponse(url="/#connectors")

        if user:
            link_code = create_telegram_link_code(user.id)
            return RedirectResponse(url=f"https://t.me/{bot_username}?start={link_code}")
        return RedirectResponse(url=f"https://t.me/{bot_username}")
    finally:
        db.close()


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT
    }


static_dir = Path(__file__).resolve().parent.parent / "static"
if static_dir.exists():
    app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")

    @app.get("/")
    def serve_dashboard():
        index_file = static_dir / "index.html"
        if index_file.exists():
            return FileResponse(index_file)
        return {"message": "Universal Deadline Agent API running."}
