"""Make users.bodyweight_kg nullable

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-11-30 10:22:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c3d4e5f6a7b8"
down_revision: Union[str, None] = "b2c3d4e5f6a7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = {col["name"]: col for col in inspector.get_columns("users")}
    bw_col = columns.get("bodyweight_kg")

    if bw_col is not None and not bw_col.get("nullable", True):
        op.alter_column(
            "users",
            "bodyweight_kg",
            existing_type=sa.Float(),
            nullable=True,
            server_default=None,
        )

    constraints = {c["name"] for c in inspector.get_check_constraints("users")}
    if "chk_user_bodyweight_positive" in constraints:
        op.drop_constraint("chk_user_bodyweight_positive", "users", type_="check")
    op.create_check_constraint(
        "chk_user_bodyweight_positive",
        "users",
        "bodyweight_kg IS NULL OR (bodyweight_kg >= 20 AND bodyweight_kg <= 400)",
    )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    constraints = {c["name"] for c in inspector.get_check_constraints("users")}
    if "chk_user_bodyweight_positive" in constraints:
        op.drop_constraint("chk_user_bodyweight_positive", "users", type_="check")
    op.create_check_constraint(
        "chk_user_bodyweight_positive",
        "users",
        "bodyweight_kg >= 20 AND bodyweight_kg <= 400",
    )

    columns = {col["name"]: col for col in inspector.get_columns("users")}
    bw_col = columns.get("bodyweight_kg")
    if bw_col is not None and bw_col.get("nullable", False):
        op.alter_column(
            "users",
            "bodyweight_kg",
            existing_type=sa.Float(),
            nullable=False,
            server_default="75.0",
        )
