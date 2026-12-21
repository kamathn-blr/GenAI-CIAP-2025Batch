from typing import List

from pydantic import BaseModel, Field, field_validator, model_validator


class CustomFoodIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    brand: str | None = Field(default=None, max_length=255)
    kcal_100g: float = Field(..., ge=0.0, le=1000.0)
    protein_100g: float = Field(..., ge=0.0, le=100.0)
    carbs_100g: float = Field(..., ge=0.0, le=100.0)
    fat_100g: float = Field(..., ge=0.0, le=100.0)
    serving_g: float | None = Field(default=None, gt=0.0, le=5000.0)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Name cannot be empty or whitespace only.")
        return stripped

    @field_validator("brand")
    @classmethod
    def strip_brand(cls, v: str | None) -> str | None:
        if v is None:
            return None
        stripped = v.strip()
        return stripped or None

    @model_validator(mode="after")
    def validate_macro_sum(self) -> "CustomFoodIn":
        if self.protein_100g + self.carbs_100g + self.fat_100g > 100.0:
            raise ValueError("Sum of protein_100g, carbs_100g, and fat_100g cannot exceed 100g per 100g.")
        return self


class FoodItemOut(BaseModel):
    source: str
    source_id: str
    name: str
    brand: str | None = None
    kcal_100g: float
    protein_100g: float
    carbs_100g: float
    fat_100g: float
    serving_g: float | None = None


class FoodSearchResponse(BaseModel):
    results: List[FoodItemOut]
    warnings: List[str]
