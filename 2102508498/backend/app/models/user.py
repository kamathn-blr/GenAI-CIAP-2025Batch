import uuid
from datetime import UTC, datetime

from sqlalchemy import Boolean, CheckConstraint, Column, DateTime, Float, Integer, String
from sqlalchemy.orm import relationship

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    user_id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    name = Column(String(100), nullable=False)
    bodyweight_kg = Column(Float, nullable=True, default=None)
    height_cm = Column(Float, nullable=True)
    age = Column(Integer, nullable=True)
    sex = Column(String(10), nullable=True)  # 'male' or 'female'
    activity_level = Column(
        String(20), nullable=True
    )  # 'sedentary', 'light', 'moderate', 'very_active', 'extra_active'
    goal = Column(String(20), nullable=True)  # 'lose', 'maintain', 'gain'
    target_calories = Column(Integer, nullable=False, default=2500)
    custom_calories_set = Column(Boolean, nullable=False, default=False, server_default="false")
    target_protein_g = Column(Float, nullable=True)
    target_carbs_g = Column(Float, nullable=True)
    target_fat_g = Column(Float, nullable=True)
    hide_calorie_targets = Column(Boolean, nullable=False, default=False, server_default="false")
    training_experience = Column(String(500), nullable=True)
    injury_history = Column(String(1000), nullable=True)
    strength_history = Column(String(1000), nullable=True)
    timezone = Column(String(50), nullable=False, default="UTC")
    created_at = Column(DateTime, nullable=False, default=lambda: datetime.now(UTC))

    __table_args__ = (
        CheckConstraint(
            "bodyweight_kg IS NULL OR (bodyweight_kg >= 20 AND bodyweight_kg <= 400)",
            name="chk_user_bodyweight_positive",
        ),
        CheckConstraint("height_cm IS NULL OR (height_cm >= 50 AND height_cm <= 260)", name="chk_user_height_range"),
        CheckConstraint("age IS NULL OR (age >= 10 AND age <= 100)", name="chk_user_age_range"),
        CheckConstraint("sex IS NULL OR sex IN ('male', 'female')", name="chk_user_sex_valid"),
        CheckConstraint(
            "activity_level IS NULL OR activity_level IN ('sedentary', 'light', 'moderate', 'very_active', 'extra_active')",
            name="chk_user_activity_valid",
        ),
        CheckConstraint("goal IS NULL OR goal IN ('lose', 'maintain', 'gain')", name="chk_user_goal_valid"),
        CheckConstraint("target_calories > 0", name="chk_user_target_calories_positive"),
        CheckConstraint("target_protein_g IS NULL OR target_protein_g >= 0", name="chk_user_target_protein_nonneg"),
        CheckConstraint("target_carbs_g IS NULL OR target_carbs_g >= 0", name="chk_user_target_carbs_nonneg"),
        CheckConstraint("target_fat_g IS NULL OR target_fat_g >= 0", name="chk_user_target_fat_nonneg"),
    )

    # Cascade relationships: user deletion removes all their data
    workouts = relationship("Workout", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)
    nutrition_entries = relationship(
        "Nutrition", back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    readiness_entries = relationship(
        "DailyReadiness", back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
