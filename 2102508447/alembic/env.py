from alembic import context
from sqlalchemy import create_engine

import app.models  # noqa: F401
from app.config import get_settings
from app.db import Base, normalize_url

target_metadata = Base.metadata
url = normalize_url(get_settings().database_url)


def run_migrations_online():
    engine = create_engine(url)
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
