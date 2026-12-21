from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


def _build_engine():
    settings = get_settings()
    db_url = settings.normalized_database_url
    connect_args = {}
    engine_kwargs = {"pool_pre_ping": True}
    if db_url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
    elif db_url.startswith("postgresql"):
        # Fail fast on unreachable sockets and avoid psycopg3 prepared-statement issues on poolers.
        connect_args = {"connect_timeout": 10, "prepare_threshold": None}
        engine_kwargs["pool_recycle"] = 300
    return create_engine(
        db_url,
        connect_args=connect_args,
        **engine_kwargs,
    )


engine = _build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
