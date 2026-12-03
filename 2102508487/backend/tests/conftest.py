"""Test isolation.

``backend/app/config.py`` resolves settings once, when the ``app`` package is
first imported, and ``backend/app/database.py`` opens its store at the same
moment. pytest loads ``conftest.py`` before any test module, so the environment
below is applied before that import happens.

Result: the suite always runs against a throwaway SQLite file and never touches
``backend/documind.db`` or a configured Supabase database.
"""

import os
import tempfile
from pathlib import Path

TEST_DATABASE = Path(tempfile.mkdtemp(prefix="documind-tests-")) / "test.db"

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DATABASE.as_posix()}"
os.environ["ENVIRONMENT"] = "test"
os.environ["JWT_SECRET_KEY"] = "test-signing-key-that-is-long-enough-for-hs256"
os.environ["OPENAI_API_KEY"] = ""
os.environ["MAX_AI_REQUESTS_PER_USER"] = "1000"
