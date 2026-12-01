"""Add team_messages table for team chat and call events

Revision ID: 0002_team_messages
Revises: 0001_initial
Create Date: 2026-11-30 00:00:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0002_team_messages"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "team_messages",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("team_id", sa.String(length=36), sa.ForeignKey("teams.id", ondelete="CASCADE"), nullable=False),
        sa.Column("sender_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("recipient_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("message_type", sa.String(length=30), nullable=False, server_default="text"),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_team_messages_team_id", "team_messages", ["team_id"])
    op.create_index("ix_team_messages_sender_id", "team_messages", ["sender_id"])
    op.create_index("ix_team_messages_recipient_id", "team_messages", ["recipient_id"])
    op.create_index("ix_team_messages_created_at", "team_messages", ["created_at"])


def downgrade() -> None:
    op.drop_table("team_messages")
