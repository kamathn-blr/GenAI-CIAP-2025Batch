from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def normalize_url(url: str) -> str:
    """Make hosted Postgres URLs use the psycopg 3 driver."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def make_engine(url: str):
    url = normalize_url(url)
    if url.startswith("sqlite"):
        if url in ("sqlite://", "sqlite:///:memory:"):
            # in-memory databases exist per connection: share a single one (tests, eval harness)
            return create_engine(
                url, connect_args={"check_same_thread": False}, poolclass=StaticPool
            )
        # file databases (local dev): a normal pool, so parallel requests get their own connections
        return create_engine(url, connect_args={"check_same_thread": False, "timeout": 30})
    # Serverless: keep the pool tiny and check connections before use.
    # prepare_threshold=None: Supabase's transaction pooler (PgBouncer) can't hold prepared statements.
    # Idle connections can be dropped silently by the pooler, which would leave the next request
    # blocked on a dead socket: recycle them, enable TCP keepalives and bound every wait.
    return create_engine(url, pool_pre_ping=True, pool_size=3, max_overflow=7, pool_timeout=10,
                         pool_recycle=240,
                         connect_args={"prepare_threshold": None, "connect_timeout": 10,
                                       "keepalives": 1, "keepalives_idle": 30,
                                       "keepalives_interval": 10, "keepalives_count": 3})


_engine = None
_SessionLocal = None


def get_engine():
    global _engine, _SessionLocal
    if _engine is None:
        _engine = make_engine(get_settings().database_url)
        _SessionLocal = sessionmaker(_engine, expire_on_commit=False)
    return _engine


def get_db() -> Iterator[Session]:
    get_engine()
    session = _SessionLocal()
    try:
        yield session
    finally:
        session.close()
