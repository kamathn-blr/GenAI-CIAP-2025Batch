"""Run migrations against DATABASE_URL: python scripts/migrate.py"""
from alembic import command
from alembic.config import Config

command.upgrade(Config("alembic.ini"), "head")
print("migrations applied")
