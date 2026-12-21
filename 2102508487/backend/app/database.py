import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import settings


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


class Database:
    TABLES = {"users", "projects", "documents", "chats", "jobs"}

    def __init__(self):
        self.url = settings.database_url
        self.backend = "sqlite"
        self.path = ""
        self._sqlite_uri = False
        self._sqlite_anchor = None
        self._schema_ready = True
        self._applying_schema = False

        if self.url.startswith(("postgres://", "postgresql://")):
            self.backend = "postgresql"
            # Attempt the schema now, but never fail process startup: a paused or
            # still-booting Postgres must not prevent the API from serving health
            # checks. Creation is retried on the first real query instead.
            try:
                self._initialize_postgres()
            except Exception:
                self._schema_ready = False
        elif self.url.startswith("sqlite:///"):
            self.path = self.url.removeprefix("sqlite:///")
            if self.path == ":memory:":
                # Each operation opens its own connection. A plain :memory:
                # database is private to one connection, so later operations
                # would see an empty database after initialization.
                self.path = f"file:documind-{uuid.uuid4().hex}?mode=memory&cache=shared"
                self._sqlite_uri = True
                self._sqlite_anchor = sqlite3.connect(self.path, uri=True, timeout=10)
            else:
                Path(self.path).parent.mkdir(parents=True, exist_ok=True)
            self._initialize_sqlite()
        else:
            raise ValueError("DATABASE_URL must use sqlite:/// or postgresql://")

    @contextmanager
    def connect(self):
        """Open and reliably close a SQLite connection."""
        conn = sqlite3.connect(self.path, timeout=10, uri=self._sqlite_uri)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    @contextmanager
    def pg_connect(self):
        import psycopg
        from psycopg.rows import dict_row

        # Supabase requires TLS. Session-pooler URLs are recommended for hosts
        # that only support IPv4 and preserve normal Postgres session behavior.
        with psycopg.connect(self.url, connect_timeout=8, row_factory=dict_row, sslmode="require") as conn:
            if not self._schema_ready and not self._applying_schema:
                self._applying_schema = True
                try:
                    self._initialize_postgres()
                    self._schema_ready = True
                finally:
                    self._applying_schema = False
            yield conn

    def _initialize_sqlite(self):
        with self.connect() as conn:
            conn.executescript("""
                CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user');
                CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, project_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT '');
                CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, project_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT '');
                CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, project_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT '');
                CREATE TABLE IF NOT EXISTS upload_chunks (upload_id TEXT NOT NULL, owner_id TEXT NOT NULL, chunk_index INTEGER NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL DEFAULT '', PRIMARY KEY (upload_id, chunk_index));
                CREATE INDEX IF NOT EXISTS ix_projects_owner_updated ON projects(owner_id, updated_at);
                CREATE INDEX IF NOT EXISTS ix_documents_owner_project ON documents(owner_id, project_id);
                CREATE INDEX IF NOT EXISTS ix_chats_owner_project ON chats(owner_id, project_id);
                CREATE INDEX IF NOT EXISTS ix_jobs_owner_project ON jobs(owner_id, project_id);
            """)
            if "role" not in {row["name"] for row in conn.execute("PRAGMA table_info(users)")}:
                conn.execute("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'")
            for table in ("documents", "chats", "jobs"):
                columns = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})")}
                if "created_at" not in columns:
                    conn.execute(f"ALTER TABLE {table} ADD COLUMN created_at TEXT NOT NULL DEFAULT ''")

    def _initialize_postgres(self):
        with self.pg_connect() as conn:
            statements = [
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    email TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'user'
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS projects (
                    id TEXT PRIMARY KEY,
                    owner_id TEXT NOT NULL,
                    data JSONB NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    owner_id TEXT NOT NULL,
                    project_id TEXT NOT NULL,
                    data JSONB NOT NULL,
                    created_at TEXT NOT NULL
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS chats (
                    id TEXT PRIMARY KEY,
                    owner_id TEXT NOT NULL,
                    project_id TEXT NOT NULL,
                    data JSONB NOT NULL,
                    created_at TEXT NOT NULL
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS jobs (
                    id TEXT PRIMARY KEY,
                    owner_id TEXT NOT NULL,
                    project_id TEXT NOT NULL,
                    data JSONB NOT NULL,
                    created_at TEXT NOT NULL
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS upload_chunks (
                    upload_id TEXT NOT NULL,
                    owner_id TEXT NOT NULL,
                    chunk_index INTEGER NOT NULL,
                    data BYTEA NOT NULL,
                    created_at TEXT NOT NULL,
                    PRIMARY KEY (upload_id, chunk_index)
                )
                """,
                "CREATE INDEX IF NOT EXISTS ix_projects_owner_updated ON projects(owner_id, updated_at DESC)",
                "CREATE INDEX IF NOT EXISTS ix_documents_owner_project ON documents(owner_id, project_id)",
                "CREATE INDEX IF NOT EXISTS ix_chats_owner_project ON chats(owner_id, project_id)",
                "CREATE INDEX IF NOT EXISTS ix_jobs_owner_project ON jobs(owner_id, project_id)",
            ]
            # Execute DDL separately so drivers never send multi-command SQL.
            for statement in statements:
                conn.execute(statement)

    def _check_table(self, table: str):
        if table not in self.TABLES:
            raise ValueError("Unknown database table")

    def ping(self):
        if self.backend == "postgresql":
            with self.pg_connect() as conn:
                conn.execute("SELECT 1")
        else:
            with self.connect() as conn:
                conn.execute("SELECT 1")
        return self.backend

    def _get(self, table: str, item_id: str):
        self._check_table(table)
        if self.backend == "postgresql":
            with self.pg_connect() as conn:
                row = conn.execute(f"SELECT * FROM {table} WHERE id=%s", (item_id,)).fetchone()
            if not row:
                return None
            return dict(row) if table == "users" else row["data"]
        with self.connect() as conn:
            row = conn.execute(f"SELECT * FROM {table} WHERE id=?", (item_id,)).fetchone()
        if not row:
            return None
        return dict(row) if table == "users" else json.loads(row["data"])

    def get_user(self, user_id):
        return self._get("users", user_id)

    def user_by_email(self, email):
        if self.backend == "postgresql":
            with self.pg_connect() as conn:
                row = conn.execute("SELECT * FROM users WHERE email=%s", (email,)).fetchone()
            return dict(row) if row else None
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        return dict(row) if row else None

    def create_user(self, user):
        if self.backend == "postgresql":
            with self.pg_connect() as conn:
                conn.execute(
                    "INSERT INTO users (id,email,name,password_hash,created_at,role) VALUES (%s,%s,%s,%s,%s,%s)",
                    (user["id"], user["email"], user["name"], user["password_hash"], user["created_at"], user.get("role", "user")),
                )
        else:
            with self.connect() as conn:
                conn.execute(
                    "INSERT INTO users (id,email,name,password_hash,created_at,role) VALUES (?,?,?,?,?,?)",
                    (user["id"], user["email"], user["name"], user["password_hash"], user["created_at"], user.get("role", "user")),
                )

    def put(self, table: str, data: dict[str, Any], owner_id: str, project_id: str | None = None):
        self._check_table(table)
        if table == "users":
            raise ValueError("Use create_user to persist users")
        item_id = data["id"]
        created_at = data.get("created_at", now())
        updated_at = data.get("updated_at", now())
        project = project_id or ""

        if self.backend == "postgresql":
            from psycopg.types.json import Jsonb

            with self.pg_connect() as conn:
                if table == "projects":
                    conn.execute(
                        "INSERT INTO projects (id,owner_id,data,created_at,updated_at) VALUES (%s,%s,%s,%s,%s) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data,updated_at=EXCLUDED.updated_at",
                        (item_id, owner_id, Jsonb(data), created_at, updated_at),
                    )
                else:
                    conn.execute(
                        f"INSERT INTO {table} (id,owner_id,project_id,data,created_at) VALUES (%s,%s,%s,%s,%s) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data",
                        (item_id, owner_id, project, Jsonb(data), created_at),
                    )
        else:
            if table == "projects":
                with self.connect() as conn:
                    conn.execute(
                        "INSERT INTO projects VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at",
                        (item_id, owner_id, json.dumps(data), created_at, updated_at),
                    )
            else:
                with self.connect() as conn:
                    conn.execute(
                        f"INSERT INTO {table} (id,owner_id,project_id,data,created_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
                        (item_id, owner_id, project, json.dumps(data), created_at),
                    )

    def owned(self, table: str, owner_id: str, item_id: str):
        self._check_table(table)
        if table == "users":
            user = self.get_user(item_id)
            return user if user and user["id"] == owner_id else None
        if self.backend == "postgresql":
            with self.pg_connect() as conn:
                row = conn.execute(f"SELECT data FROM {table} WHERE id=%s AND owner_id=%s", (item_id, owner_id)).fetchone()
            return row["data"] if row else None
        with self.connect() as conn:
            row = conn.execute(f"SELECT data FROM {table} WHERE id=? AND owner_id=?", (item_id, owner_id)).fetchone()
        return json.loads(row["data"]) if row else None

    def list_owned(self, table: str, owner_id: str, project_id: str | None = None):
        self._check_table(table)
        if table == "users":
            user = self.get_user(owner_id)
            return [user] if user else []
        if self.backend == "postgresql":
            with self.pg_connect() as conn:
                if table == "projects":
                    rows = conn.execute("SELECT data FROM projects WHERE owner_id=%s ORDER BY updated_at DESC", (owner_id,)).fetchall()
                elif project_id:
                    rows = conn.execute(f"SELECT data FROM {table} WHERE owner_id=%s AND project_id=%s ORDER BY created_at DESC", (owner_id, project_id)).fetchall()
                else:
                    rows = conn.execute(f"SELECT data FROM {table} WHERE owner_id=%s ORDER BY created_at DESC", (owner_id,)).fetchall()
            return [row["data"] for row in rows]

        with self.connect() as conn:
            if table == "projects":
                rows = conn.execute("SELECT data FROM projects WHERE owner_id=? ORDER BY updated_at DESC", (owner_id,)).fetchall()
            elif project_id:
                rows = conn.execute(f"SELECT data FROM {table} WHERE owner_id=? AND project_id=? ORDER BY created_at DESC", (owner_id, project_id)).fetchall()
            else:
                rows = conn.execute(f"SELECT data FROM {table} WHERE owner_id=? ORDER BY created_at DESC", (owner_id,)).fetchall()
        return [json.loads(row["data"]) for row in rows]

    def delete_project(self, project_id: str, owner_id: str):
        if self.backend == "postgresql":
            with self.pg_connect() as conn:
                deleted = conn.execute("DELETE FROM projects WHERE id=%s AND owner_id=%s", (project_id, owner_id)).rowcount
                if not deleted:
                    return False
                for table in ("documents", "chats", "jobs"):
                    conn.execute(f"DELETE FROM {table} WHERE project_id=%s AND owner_id=%s", (project_id, owner_id))
                return True
        with self.connect() as conn:
            deleted = conn.execute("DELETE FROM projects WHERE id=? AND owner_id=?", (project_id, owner_id)).rowcount
            if not deleted:
                return False
            for table in ("documents", "chats", "jobs"):
                conn.execute(f"DELETE FROM {table} WHERE project_id=? AND owner_id=?", (project_id, owner_id))
        return True

    def put_upload_chunk(self, upload_id: str, owner_id: str, chunk_index: int, data: bytes):
        """Persist a single binary upload chunk for later assembly."""
        timestamp = now()
        if self.backend == "postgresql":
            with self.pg_connect() as conn:
                conn.execute(
                    "INSERT INTO upload_chunks (upload_id, owner_id, chunk_index, data, created_at) VALUES (%s, %s, %s, %s, %s) ON CONFLICT (upload_id, chunk_index) DO UPDATE SET data=EXCLUDED.data, created_at=EXCLUDED.created_at WHERE upload_chunks.owner_id=EXCLUDED.owner_id",
                    (upload_id, owner_id, chunk_index, data, timestamp),
                )
            return
        with self.connect() as conn:
            conn.execute(
                "INSERT INTO upload_chunks (upload_id, owner_id, chunk_index, data, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (upload_id, chunk_index) DO UPDATE SET data=excluded.data, created_at=excluded.created_at WHERE upload_chunks.owner_id=excluded.owner_id",
                (upload_id, owner_id, chunk_index, data, timestamp),
            )

    def get_upload_chunks(self, upload_id: str, owner_id: str) -> list[tuple[int, bytes]]:
        """Fetch ordered binary chunks belonging to an owner's upload."""
        if self.backend == "postgresql":
            with self.pg_connect() as conn:
                rows = conn.execute(
                    "SELECT chunk_index, data FROM upload_chunks WHERE upload_id=%s AND owner_id=%s ORDER BY chunk_index ASC",
                    (upload_id, owner_id),
                ).fetchall()
            return [(row["chunk_index"], bytes(row["data"])) for row in rows]
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT chunk_index, data FROM upload_chunks WHERE upload_id=? AND owner_id=? ORDER BY chunk_index ASC",
                (upload_id, owner_id),
            ).fetchall()
        return [(row["chunk_index"], bytes(row["data"])) for row in rows]

    def delete_upload_chunks(self, upload_id: str, owner_id: str):
        """Remove temporary binary chunks after assembly or failure."""
        if self.backend == "postgresql":
            with self.pg_connect() as conn:
                conn.execute("DELETE FROM upload_chunks WHERE upload_id=%s AND owner_id=%s", (upload_id, owner_id))
            return
        with self.connect() as conn:
            conn.execute("DELETE FROM upload_chunks WHERE upload_id=? AND owner_id=?", (upload_id, owner_id))

    def prune_stale_upload_chunks(self, cutoff_iso: str):
        """Delete abandoned upload chunks older than cutoff_iso."""
        if self.backend == "postgresql":
            with self.pg_connect() as conn:
                conn.execute("DELETE FROM upload_chunks WHERE created_at < %s", (cutoff_iso,))
            return
        with self.connect() as conn:
            conn.execute("DELETE FROM upload_chunks WHERE created_at < ?", (cutoff_iso,))

    @staticmethod
    def new_id():
        return str(uuid.uuid4())


db = Database()
