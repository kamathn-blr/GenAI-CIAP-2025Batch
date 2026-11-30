"""server-side sessions and first-run setup columns

Revision ID: 0002
Revises: 0001
"""
from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    # first-run setup answers; everyone who already has a profile counts as set up
    op.add_column("profiles", sa.Column("occupation", sa.String(length=20), nullable=True))
    op.add_column("profiles", sa.Column("goals", sa.String(length=200), nullable=True))
    op.add_column("profiles", sa.Column("onboarding_done", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.execute("UPDATE profiles SET onboarding_done = TRUE")
    op.create_table(
        "sessions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("last_seen_at", sa.DateTime(), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("user_agent", sa.String(length=200), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_sessions_user_id"), "sessions", ["user_id"], unique=False)
    op.create_index(op.f("ix_sessions_token_hash"), "sessions", ["token_hash"], unique=True)


def downgrade():
    op.drop_column("profiles", "onboarding_done")
    op.drop_column("profiles", "goals")
    op.drop_column("profiles", "occupation")
    op.drop_index(op.f("ix_sessions_token_hash"), table_name="sessions")
    op.drop_index(op.f("ix_sessions_user_id"), table_name="sessions")
    op.drop_table("sessions")
