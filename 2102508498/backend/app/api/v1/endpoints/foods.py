from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import get_current_user_id
from app.models.food import UserFood
from app.schemas.food import CustomFoodIn, FoodItemOut, FoodSearchResponse
from app.services.food_search_service import normalize, search_foods

router = APIRouter()


@router.get("/search", response_model=FoodSearchResponse)
@limiter.limit("30/minute")
def search_foods_endpoint(
    request: Request,
    q: str = Query(..., min_length=2, max_length=80),
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    return search_foods(db, user_id=user_id, query=q)


@router.post("/custom", response_model=FoodItemOut, status_code=status.HTTP_201_CREATED)
def create_custom_food(
    food_in: CustomFoodIn,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    entry = UserFood(
        user_id=user_id,
        name=food_in.name,
        brand=food_in.brand,
        kcal_100g=round(food_in.kcal_100g, 1),
        protein_100g=round(food_in.protein_100g, 1),
        carbs_100g=round(food_in.carbs_100g, 1),
        fat_100g=round(food_in.fat_100g, 1),
        serving_g=round(food_in.serving_g, 1) if food_in.serving_g is not None else None,
    )
    db.add(entry)
    db.flush()
    return normalize(
        source="user",
        source_id=str(entry.id),
        name=entry.name,
        brand=entry.brand,
        kcal=entry.kcal_100g,
        protein=entry.protein_100g,
        carbs=entry.carbs_100g,
        fat=entry.fat_100g,
        serving_g=entry.serving_g,
    )


@router.get("/custom", response_model=List[FoodItemOut])
def list_custom_foods(
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    entries = (
        db.query(UserFood)
        .filter(UserFood.user_id == user_id)
        .order_by(UserFood.created_at.desc(), UserFood.id.desc())
        .all()
    )
    return [
        normalize(
            source="user",
            source_id=str(entry.id),
            name=entry.name,
            brand=entry.brand,
            kcal=entry.kcal_100g,
            protein=entry.protein_100g,
            carbs=entry.carbs_100g,
            fat=entry.fat_100g,
            serving_g=entry.serving_g,
        )
        for entry in entries
    ]


@router.delete("/custom/{food_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_custom_food(
    food_id: int,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    entry = db.query(UserFood).filter(UserFood.id == food_id, UserFood.user_id == user_id).first()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Custom food {food_id} not found.")
    db.delete(entry)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
