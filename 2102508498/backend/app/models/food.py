from datetime import UTC, datetime

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import relationship

from app.core.database import Base


class FoodCache(Base):
    __tablename__ = "food_cache"

    id = Column(Integer, primary_key=True, autoincrement=True)
    source = Column(String(10), nullable=False)
    source_id = Column(String(64), nullable=False)
    name = Column(String(255), nullable=False, index=True)
    brand = Column(String(255), nullable=True)
    kcal_100g = Column(Float, nullable=False)
    protein_100g = Column(Float, nullable=False)
    carbs_100g = Column(Float, nullable=False)
    fat_100g = Column(Float, nullable=False)
    serving_g = Column(Float, nullable=True)
    fetched_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC))

    __table_args__ = (UniqueConstraint("source", "source_id", name="uq_food_cache_source_id"),)


class UserFood(Base):
    __tablename__ = "user_foods"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String(36), ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    brand = Column(String(255), nullable=True)
    kcal_100g = Column(Float, nullable=False)
    protein_100g = Column(Float, nullable=False)
    carbs_100g = Column(Float, nullable=False)
    fat_100g = Column(Float, nullable=False)
    serving_g = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC))

    user = relationship("User", backref="custom_foods")
