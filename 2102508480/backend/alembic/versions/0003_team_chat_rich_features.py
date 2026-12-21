"""Add reply_to_id, gif_url, and team_chat_read_receipts

Revision ID: 0003_team_chat_rich_features
Revises: 0002_team_messages
Create Date: 2026-11-30 00:00:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0003_team_chat_rich_features"
down_revision: Union[str, None] = "0002_team_messages"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("team_messages") as batch_op:
        batch_op.add_column(sa.Column("reply_to_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("gif_url", sa.String(length=600), nullable=True))
        batch_op.create_foreign_key(
            "fk_team_messages_reply_to_id",
            "team_messages",
            ["reply_to_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index("ix_team_messages_reply_to_id", ["reply_to_id"])

    op.create_table(
        "team_chat_read_receipts",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("team_id", sa.String(length=36), sa.ForeignKey("teams.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("chat_scope", sa.String(length=80), nullable=False),
        sa.Column("last_read_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("team_id", "user_id", "chat_scope", name="uq_team_chat_read_receipt"),
    )
    op.create_index("ix_team_chat_read_receipts_team_id", "team_chat_read_receipts", ["team_id"])
    op.create_index("ix_team_chat_read_receipts_user_id", "team_chat_read_receipts", ["user_id"])
    op.create_index("ix_team_chat_read_receipts_chat_scope", "team_chat_read_receipts", ["chat_scope"])


def downgrade() -> None:
    op.drop_table("team_chat_read_receipts")
    with op.batch_alter_table("team_messages") as batch_op:
        batch_op.drop_index("ix_team_messages_reply_to_id")
        batch_op.drop_constraint("fk_team_messages_reply_to_id", type_="foreignkey")
        batch_op.drop_column("gif_url")
        batch_op.drop_column("reply_to_id")
