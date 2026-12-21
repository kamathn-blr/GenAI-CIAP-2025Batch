"""API keys, webhooks and WhatsApp linking

Revision ID: 0003
Revises: 0002
"""
from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("api_keys",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("prefix", sa.String(12), nullable=False),
        sa.Column("key_hash", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("last_used_at", sa.DateTime()),
        sa.Column("revoked_at", sa.DateTime()),
        sa.Column("window_start", sa.DateTime()),
        sa.Column("window_count", sa.Integer(), nullable=False, server_default="0"))
    op.create_index("ix_api_keys_user_id", "api_keys", ["user_id"])
    op.create_index("ix_api_keys_key_hash", "api_keys", ["key_hash"], unique=True)
    op.create_table("webhooks",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("url", sa.String(500), nullable=False),
        sa.Column("events", sa.String(200), nullable=False, server_default="*"),
        sa.Column("secret_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("consecutive_failures", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("disabled_reason", sa.String(100)),
        sa.Column("created_at", sa.DateTime(), nullable=False))
    op.create_index("ix_webhooks_user_id", "webhooks", ["user_id"])
    op.create_table("webhook_deliveries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("webhook_id", sa.Integer(), sa.ForeignKey("webhooks.id"), nullable=False),
        sa.Column("event", sa.String(40), nullable=False),
        sa.Column("event_id", sa.String(40), nullable=False),
        sa.Column("payload", sa.Text(), nullable=False),
        sa.Column("status", sa.String(10), nullable=False, server_default="pending"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("response_code", sa.Integer()),
        sa.Column("error", sa.String(200)),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("delivered_at", sa.DateTime()))
    op.create_index("ix_webhook_deliveries_webhook_id", "webhook_deliveries", ["webhook_id"])
    op.create_table("whatsapp_links",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("phone_hash", sa.String(64), nullable=False),
        sa.Column("linked_at", sa.DateTime(), nullable=False))
    op.create_index("ix_whatsapp_links_user_id", "whatsapp_links", ["user_id"], unique=True)
    op.create_index("ix_whatsapp_links_phone_hash", "whatsapp_links", ["phone_hash"], unique=True)
    op.create_table("whatsapp_codes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("code", sa.String(12), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=False))
    op.create_index("ix_whatsapp_codes_user_id", "whatsapp_codes", ["user_id"])
    op.create_index("ix_whatsapp_codes_code", "whatsapp_codes", ["code"], unique=True)
    op.create_table("whatsapp_messages",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("wa_message_id", sa.String(120), nullable=False),
        sa.Column("phone_hash", sa.String(64), nullable=False),
        sa.Column("direction", sa.String(3), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False))
    op.create_index("ix_whatsapp_messages_wa_message_id", "whatsapp_messages", ["wa_message_id"], unique=True)
    op.create_index("ix_whatsapp_messages_phone_hash", "whatsapp_messages", ["phone_hash"])


def downgrade():
    for t in ("whatsapp_messages", "whatsapp_codes", "whatsapp_links", "webhook_deliveries", "webhooks", "api_keys"):
        op.drop_table(t)
