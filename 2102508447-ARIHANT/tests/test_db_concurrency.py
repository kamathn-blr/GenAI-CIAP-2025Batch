import threading

from sqlalchemy import text

from app.db import Base, make_engine


def test_file_sqlite_survives_parallel_writers(tmp_path):
    """Regression: a single shared connection made parallel requests crash on local file databases."""
    import app.models  # noqa: F401
    engine = make_engine(f"sqlite:///{tmp_path / 'c.db'}")
    Base.metadata.create_all(engine)
    errors = []

    def writer(i):
        try:
            for j in range(10):
                with engine.begin() as conn:
                    conn.execute(text("INSERT INTO users (email, password_hash, created_at) VALUES (:e, 'x', CURRENT_TIMESTAMP)"),
                                 {"e": f"u{i}-{j}@x.com"})
        except Exception as exc:  # noqa: BLE001
            errors.append(exc)

    threads = [threading.Thread(target=writer, args=(i,)) for i in range(12)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert errors == []
    with engine.connect() as conn:
        assert conn.execute(text("SELECT count(*) FROM users")).scalar() == 120


def test_postgres_pool_is_sized_for_slow_chat_requests():
    """A chat turn holds its connection while the model thinks; a tiny pool queues everyone else."""
    engine = make_engine("postgresql://u:p@localhost:6543/db")
    assert engine.pool.size() >= 3
    assert engine.pool._max_overflow >= 7
    assert engine.pool.timeout() <= 15      # fail fast rather than hang for 30 s


def test_postgres_connections_are_recycled_and_cannot_hang_forever():
    """Idle pooled connections can be dropped silently by the pooler; recycle them and bound every wait."""
    engine = make_engine("postgresql://u:p@localhost:6543/db")
    assert 0 < engine.pool._recycle <= 300
    import inspect, app.db as dbmod
    src = inspect.getsource(dbmod.make_engine)
    assert "connect_timeout" in src and "keepalives" in src
