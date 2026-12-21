from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from app.core.config import settings

# SQLite requires check_same_thread=False
connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def _ensure_user_columns():
    """Safely add new auth/profile columns on existing databases without data loss."""
    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("users")}
    migrations = [
        ("full_name", "VARCHAR(128) DEFAULT 'Rupesh'"),
        ("role", "VARCHAR(32) DEFAULT 'student'"),
        ("password_hash", "VARCHAR(256)"),
        ("telegram_chat_id", "VARCHAR(64)"),
    ]
    with engine.begin() as conn:
        for col_name, col_def in migrations:
            if col_name not in existing:
                conn.execute(text(f"ALTER TABLE users ADD COLUMN {col_name} {col_def}"))


def init_db():
    from app.models import entities  # ensure models are imported
    from app.core.security import hash_password
    Base.metadata.create_all(bind=engine)
    _ensure_user_columns()

    # Ensure default Student & Faculty accounts exist for one-time password auth
    db = SessionLocal()
    try:
        default_user = db.query(entities.User).filter_by(id="default-user").first()
        if not default_user:
            default_user = entities.User(
                id="default-user",
                email="user@deadlineagent.ai",
                full_name="Rupesh",
                role="student",
                password_hash=hash_password("student123"),
                timezone=settings.DEFAULT_TIMEZONE,
                locale=settings.DEFAULT_LOCALE,
                mode=settings.DEFAULT_MODE,
                quiet_hours_start=settings.QUIET_HOURS_START,
                quiet_hours_end=settings.QUIET_HOURS_END
            )
            db.add(default_user)
            db.commit()
        else:
            default_user.mode = "autopilot"
            if not default_user.role:
                default_user.role = "student"
            if not default_user.full_name:
                default_user.full_name = "Rupesh"
            if not default_user.password_hash:
                default_user.password_hash = hash_password("student123")
            db.commit()

        faculty_user = db.query(entities.User).filter_by(email="faculty@deadlineagent.ai").first()
        if not faculty_user:
            faculty_user = entities.User(
                id="faculty-default",
                email="faculty@deadlineagent.ai",
                full_name="Prof. Rao",
                role="faculty",
                password_hash=hash_password("faculty123"),
                timezone=settings.DEFAULT_TIMEZONE,
                locale=settings.DEFAULT_LOCALE,
                mode="autopilot",
                quiet_hours_start=settings.QUIET_HOURS_START,
                quiet_hours_end=settings.QUIET_HOURS_END
            )
            db.add(faculty_user)
            db.commit()
    finally:
        db.close()
