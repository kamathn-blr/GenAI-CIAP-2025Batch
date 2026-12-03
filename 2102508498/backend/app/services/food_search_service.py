import logging
import re
from datetime import UTC, datetime
from typing import Any, Dict, List, Tuple

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.food import FoodCache, UserFood

logger = logging.getLogger(__name__)

USDA_SEARCH_URL = "https://api.nal.usda.gov/fdc/v1/foods/search"
OFF_SEARCH_URL = "https://world.openfoodfacts.org/cgi/search.pl"


def normalize(
    source: str,
    source_id: str,
    name: str,
    brand: str | None,
    kcal: float,
    protein: float,
    carbs: float,
    fat: float,
    serving_g: float | None,
) -> Dict[str, Any]:
    return {
        "source": source,
        "source_id": str(source_id),
        "name": name.strip(),
        "brand": brand.strip() if brand and brand.strip() else None,
        "kcal_100g": round(float(kcal), 1),
        "protein_100g": round(float(protein), 1),
        "carbs_100g": round(float(carbs), 1),
        "fat_100g": round(float(fat), 1),
        "serving_g": round(float(serving_g), 1) if serving_g is not None else None,
    }


def _parse_off_serving_g(serving_size: Any) -> float | None:
    if not serving_size or not isinstance(serving_size, str):
        return None
    match = re.match(r"^\s*(\d+(?:\.\d+)?)\s*g\s*$", serving_size, re.IGNORECASE)
    if match:
        val = float(match.group(1))
        return val if val > 0 else None
    return None


def _search_usda_internal(query: str) -> Tuple[List[Dict[str, Any]], bool]:
    api_key = (settings.USDA_API_KEY or "").strip()
    if not api_key:
        logger.info("USDA disabled: no key set")
        return [], False

    try:
        with httpx.Client(timeout=settings.FOOD_SEARCH_TIMEOUT_SECONDS) as client:
            resp = client.get(
                USDA_SEARCH_URL,
                params={"api_key": api_key, "query": query, "pageSize": 10},
            )
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:
        logger.warning("USDA search failed: %s", type(exc).__name__)
        return [], True

    results: List[Dict[str, Any]] = []
    for item in data.get("foods", []) or []:
        nutrients: Dict[str, float] = {}
        for nut in item.get("foodNutrients", []) or []:
            num = str(nut.get("nutrientNumber") or "")
            nid = str(nut.get("nutrientId") or "")
            unit_name = str(nut.get("unitName") or "").upper()
            val = nut.get("value")
            if val is None:
                continue

            if num == "1008" or nid == "1008" or (num == "208" and unit_name != "KJ"):
                nutrients.setdefault("kcal", float(val))
            elif num in ("1003", "203") or nid == "1003":
                nutrients.setdefault("protein", float(val))
            elif num in ("1005", "205") or nid == "1005":
                nutrients.setdefault("carbs", float(val))
            elif num in ("1004", "204") or nid == "1004":
                nutrients.setdefault("fat", float(val))

        if "kcal" not in nutrients:
            continue

        fdc_id = item.get("fdcId")
        desc = item.get("description")
        if not fdc_id or not desc:
            continue

        serving_size = item.get("servingSize")
        serving_unit = item.get("servingSizeUnit")
        serving_g = (
            float(serving_size)
            if serving_size is not None and isinstance(serving_unit, str) and serving_unit.strip().lower() == "g"
            else None
        )

        results.append(
            normalize(
                source="usda",
                source_id=str(fdc_id),
                name=str(desc),
                brand=item.get("brandOwner"),
                kcal=nutrients["kcal"],
                protein=nutrients.get("protein", 0.0),
                carbs=nutrients.get("carbs", 0.0),
                fat=nutrients.get("fat", 0.0),
                serving_g=serving_g,
            )
        )
    return results, False


def search_usda(query: str) -> List[Dict[str, Any]]:
    results, _ = _search_usda_internal(query)
    return results


def _search_off_internal(query: str) -> Tuple[List[Dict[str, Any]], bool]:
    contact = (settings.FOOD_CONTACT_EMAIL or "").strip() or "not-set"
    headers = {"User-Agent": f"MyFitSync/1.0 (contact: {contact})"}

    try:
        with httpx.Client(timeout=settings.FOOD_SEARCH_TIMEOUT_SECONDS) as client:
            resp = client.get(
                OFF_SEARCH_URL,
                params={
                    "search_terms": query,
                    "search_simple": 1,
                    "action": "process",
                    "json": 1,
                    "page_size": 10,
                },
                headers=headers,
            )
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:
        logger.warning("Open Food Facts search failed: %s", type(exc).__name__)
        return [], True

    results: List[Dict[str, Any]] = []
    for product in data.get("products", []) or []:
        nutriments = product.get("nutriments") or {}
        kcal = nutriments.get("energy-kcal_100g")
        if kcal is None:
            continue

        code = product.get("code")
        name = product.get("product_name")
        if not code or not name or not str(name).strip():
            continue

        brands_raw = product.get("brands") or ""
        brand = brands_raw.split(",")[0].strip() if isinstance(brands_raw, str) and brands_raw.strip() else None
        serving_g = _parse_off_serving_g(product.get("serving_size"))

        results.append(
            normalize(
                source="off",
                source_id=str(code),
                name=str(name),
                brand=brand,
                kcal=float(kcal),
                protein=float(nutriments.get("proteins_100g") or 0.0),
                carbs=float(nutriments.get("carbohydrates_100g") or 0.0),
                fat=float(nutriments.get("fat_100g") or 0.0),
                serving_g=serving_g,
            )
        )
    return results, False


def search_off(query: str) -> List[Dict[str, Any]]:
    results, _ = _search_off_internal(query)
    return results


def _upsert_food_cache(db: Session, item: Dict[str, Any]) -> None:
    now = datetime.now(UTC)
    dialect_name = db.bind.dialect.name if db.bind else "postgresql"
    if dialect_name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert as pg_insert

        stmt = pg_insert(FoodCache).values(
            source=item["source"],
            source_id=item["source_id"],
            name=item["name"],
            brand=item["brand"],
            kcal_100g=item["kcal_100g"],
            protein_100g=item["protein_100g"],
            carbs_100g=item["carbs_100g"],
            fat_100g=item["fat_100g"],
            serving_g=item["serving_g"],
            fetched_at=now,
        )
        stmt = stmt.on_conflict_do_update(
            constraint="uq_food_cache_source_id",
            set_={
                "name": item["name"],
                "brand": item["brand"],
                "kcal_100g": item["kcal_100g"],
                "protein_100g": item["protein_100g"],
                "carbs_100g": item["carbs_100g"],
                "fat_100g": item["fat_100g"],
                "serving_g": item["serving_g"],
                "fetched_at": now,
            },
        )
        db.execute(stmt)
    else:
        existing = (
            db.query(FoodCache)
            .filter(FoodCache.source == item["source"], FoodCache.source_id == item["source_id"])
            .first()
        )
        if existing:
            existing.name = item["name"]
            existing.brand = item["brand"]
            existing.kcal_100g = item["kcal_100g"]
            existing.protein_100g = item["protein_100g"]
            existing.carbs_100g = item["carbs_100g"]
            existing.fat_100g = item["fat_100g"]
            existing.serving_g = item["serving_g"]
            existing.fetched_at = now
        else:
            db.add(
                FoodCache(
                    source=item["source"],
                    source_id=item["source_id"],
                    name=item["name"],
                    brand=item["brand"],
                    kcal_100g=item["kcal_100g"],
                    protein_100g=item["protein_100g"],
                    carbs_100g=item["carbs_100g"],
                    fat_100g=item["fat_100g"],
                    serving_g=item["serving_g"],
                    fetched_at=now,
                )
            )


def search_foods(db: Session, user_id: str | int, query: str) -> Dict[str, Any]:
    q = query.strip()
    if len(q) < 2:
        return {"results": [], "warnings": []}

    like_pattern = f"%{q}%"
    local_user = (
        db.query(UserFood)
        .filter(UserFood.user_id == str(user_id), UserFood.name.ilike(like_pattern))
        .order_by(UserFood.created_at.desc(), UserFood.id.desc())
        .limit(10)
        .all()
    )
    local_cache = (
        db.query(FoodCache)
        .filter(FoodCache.name.ilike(like_pattern))
        .order_by(FoodCache.fetched_at.desc(), FoodCache.id.desc())
        .limit(10)
        .all()
    )

    results: List[Dict[str, Any]] = []
    seen_ids: set[Tuple[str, str]] = set()

    for uf in local_user:
        item = normalize(
            source="user",
            source_id=str(uf.id),
            name=uf.name,
            brand=uf.brand,
            kcal=uf.kcal_100g,
            protein=uf.protein_100g,
            carbs=uf.carbs_100g,
            fat=uf.fat_100g,
            serving_g=uf.serving_g,
        )
        results.append(item)
        seen_ids.add(("user", str(uf.id)))

    for cf in local_cache:
        key = (cf.source, cf.source_id)
        if key in seen_ids:
            continue
        item = normalize(
            source=cf.source,
            source_id=cf.source_id,
            name=cf.name,
            brand=cf.brand,
            kcal=cf.kcal_100g,
            protein=cf.protein_100g,
            carbs=cf.carbs_100g,
            fat=cf.fat_100g,
            serving_g=cf.serving_g,
        )
        results.append(item)
        seen_ids.add(key)

    warnings: List[str] = []
    if len(results) < settings.FOOD_SEARCH_LOCAL_MIN_RESULTS:
        usda_items, usda_err = _search_usda_internal(q)
        off_items, off_err = _search_off_internal(q)

        if usda_err:
            warnings.append("USDA unavailable")
        if off_err:
            warnings.append("Open Food Facts unavailable")

        external = usda_items + off_items
        for ext_item in external:
            _upsert_food_cache(db, ext_item)
            key = (ext_item["source"], ext_item["source_id"])
            if key not in seen_ids:
                results.append(ext_item)
                seen_ids.add(key)

        if external:
            db.flush()

    return {"results": results, "warnings": warnings}
