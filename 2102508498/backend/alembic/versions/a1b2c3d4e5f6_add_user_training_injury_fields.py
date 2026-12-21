"""Add training_experience and injury_history fields and widen profile bounds

Revision ID: a1b2c3d4e5f6
Revises: 361a6d40e98c
Create Date: 2026-11-29 00:20:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, None] = "361a6d40e98c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("training_experience", sa.String(length=500), nullable=True))
    op.add_column("users", sa.Column("injury_history", sa.String(length=1000), nullable=True))

    op.drop_constraint("chk_user_bodyweight_positive", "users", type_="check")
    op.create_check_constraint(
        "chk_user_bodyweight_positive",
        "users",
        "bodyweight_kg >= 20 AND bodyweight_kg <= 400",
    )

    op.drop_constraint("chk_user_height_range", "users", type_="check")
    op.create_check_constraint(
        "chk_user_height_range",
        "users",
        "height_cm IS NULL OR (height_cm >= 50 AND height_cm <= 260)",
    )

    op.drop_constraint("chk_user_age_range", "users", type_="check")
    op.create_check_constraint(
        "chk_user_age_range",
        "users",
        "age IS NULL OR (age >= 10 AND age <= 100)",
    )


def downgrade() -> None:
    op.drop_constraint("chk_user_age_range", "users", type_="check")
    op.create_check_constraint(
        "chk_user_age_range",
        "users",
        "age IS NULL OR (age >= 13 AND age <= 100)",
    )

    op.drop_constraint("chk_user_height_range", "users", type_="check")
    op.create_check_constraint(
        "chk_user_height_range",
        "users",
        "height_cm IS NULL OR (height_cm >= 100 AND height_cm <= 250)",
    )

    op.drop_constraint("chk_user_bodyweight_positive", "users", type_="check")
    op.create_check_constraint(
        "chk_user_bodyweight_positive",
        "users",
        "bodyweight_kg > 0",
    )

    op.drop_column("users", "injury_history")
    op.drop_column("users", "training_experience")
