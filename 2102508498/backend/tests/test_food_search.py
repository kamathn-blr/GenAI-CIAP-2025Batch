from unittest.mock import MagicMock, patch

import httpx
from fastapi import status

from app.core.config import settings
from app.models.food import FoodCache
from app.services import food_search_service


def _mock_httpx_response(json_data: dict, status_code: int = 200):
    mock_resp = MagicMock()
    mock_resp.status_code = status_code
    mock_resp.json.return_value = json_data
    mock_resp.raise_for_status.return_value = None
    return mock_resp


def test_search_usda_parses_and_skips_missing_kcal(monkeypatch):
    monkeypatch.setattr(settings, "USDA_API_KEY", "test_usda_key")
    sample_payload = {
        "foods": [
            {
                "fdcId": 12345,
                "description": "Chicken Breast, Roasted",
                "brandOwner": "FarmFresh",
                "servingSize": 100.0,
                "servingSizeUnit": "g",
                "foodNutrients": [
                    {"nutrientNumber": "1008", "value": 165.14},
                    {"nutrientNumber": "1003", "value": 31.02},
                    {"nutrientNumber": "1005", "value": 0.0},
                    {"nutrientNumber": "1004", "value": 3.57},
                ],
            },
            {
                "fdcId": 99999,
                "description": "Missing Energy Item",
                "foodNutrients": [{"nutrientNumber": "1003", "value": 10.0}],
            },
        ]
    }

    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.get.return_value = _mock_httpx_response(sample_payload)

    with patch.object(food_search_service.httpx, "Client", return_value=mock_client):
        results = food_search_service.search_usda("chicken")

    assert len(results) == 1
    assert results[0] == {
        "source": "usda",
        "source_id": "12345",
        "name": "Chicken Breast, Roasted",
        "brand": "FarmFresh",
        "kcal_100g": 165.1,
        "protein_100g": 31.0,
        "carbs_100g": 0.0,
        "fat_100g": 3.6,
        "serving_g": 100.0,
    }


def test_search_usda_parses_legacy_nutrient_numbers_and_skips_kj(monkeypatch):
    monkeypatch.setattr(settings, "USDA_API_KEY", "test_usda_key")
    sample_payload = {
        "foods": [
            {
                "fdcId": 2707154,
                "description": "Egg, whole, boiled or poached",
                "foodNutrients": [
                    {"nutrientId": 9999, "nutrientNumber": "208", "unitName": "kJ", "value": 598.0},
                    {"nutrientId": 1008, "nutrientNumber": "208", "unitName": "KCAL", "value": 143.0},
                    {"nutrientId": 1003, "nutrientNumber": "203", "unitName": "G", "value": 12.4},
                    {"nutrientId": 1005, "nutrientNumber": "205", "unitName": "G", "value": 0.96},
                    {"nutrientId": 1004, "nutrientNumber": "204", "unitName": "G", "value": 9.96},
                ],
            }
        ]
    }

    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.get.return_value = _mock_httpx_response(sample_payload)

    with patch.object(food_search_service.httpx, "Client", return_value=mock_client):
        results = food_search_service.search_usda("boiled egg")

    assert len(results) == 1
    assert results[0]["kcal_100g"] == 143.0
    assert results[0]["protein_100g"] == 12.4
    assert results[0]["carbs_100g"] == 1.0
    assert results[0]["fat_100g"] == 10.0


def test_search_off_parses_and_sends_user_agent(monkeypatch):
    monkeypatch.setattr(settings, "FOOD_CONTACT_EMAIL", "dev@myfitsync.local")
    sample_payload = {
        "products": [
            {
                "code": "3017620422003",
                "product_name": "Greek Yogurt",
                "brands": "Chobani, DairyCo",
                "serving_size": "150 g",
                "nutriments": {
                    "energy-kcal_100g": 59.0,
                    "proteins_100g": 10.2,
                    "carbohydrates_100g": 3.6,
                    "fat_100g": 0.4,
                },
            },
            {
                "code": "0000",
                "product_name": "No Calories Product",
                "nutriments": {"proteins_100g": 5.0},
            },
        ]
    }

    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.get.return_value = _mock_httpx_response(sample_payload)

    with patch.object(food_search_service.httpx, "Client", return_value=mock_client):
        results = food_search_service.search_off("yogurt")

    assert len(results) == 1
    assert results[0]["source"] == "off"
    assert results[0]["source_id"] == "3017620422003"
    assert results[0]["brand"] == "Chobani"
    assert results[0]["serving_g"] == 150.0
    assert results[0]["kcal_100g"] == 59.0

    call_kwargs = mock_client.get.call_args.kwargs
    assert "User-Agent" in call_kwargs["headers"]
    assert "MyFitSync/1.0 (contact: dev@myfitsync.local)" == call_kwargs["headers"]["User-Agent"]


def test_search_off_uses_not_set_fallback_when_contact_email_empty(monkeypatch):
    monkeypatch.setattr(settings, "FOOD_CONTACT_EMAIL", "")
    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.get.return_value = _mock_httpx_response({"products": []})

    with patch.object(food_search_service.httpx, "Client", return_value=mock_client):
        food_search_service.search_off("apple")

    call_kwargs = mock_client.get.call_args.kwargs
    assert call_kwargs["headers"]["User-Agent"] == "MyFitSync/1.0 (contact: not-set)"


def test_usda_failure_returns_empty_and_warning(db_session, test_user_a, monkeypatch):
    monkeypatch.setattr(settings, "USDA_API_KEY", "test_usda_key")

    def side_effect(url, **kwargs):
        if "usda.gov" in url:
            raise httpx.TimeoutException("timeout")
        return _mock_httpx_response({"products": []})

    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.get.side_effect = side_effect

    with patch.object(food_search_service.httpx, "Client", return_value=mock_client):
        res = food_search_service.search_foods(db_session, test_user_a.user_id, "oatmeal")

    assert res["results"] == []
    assert "USDA unavailable" in res["warnings"]
    assert "Open Food Facts unavailable" not in res["warnings"]


def test_off_failure_returns_empty_and_warning(db_session, test_user_a, monkeypatch):
    monkeypatch.setattr(settings, "USDA_API_KEY", "")

    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.get.side_effect = httpx.ConnectError("network down")

    with patch.object(food_search_service.httpx, "Client", return_value=mock_client):
        res = food_search_service.search_foods(db_session, test_user_a.user_id, "oatmeal")

    assert res["results"] == []
    assert "Open Food Facts unavailable" in res["warnings"]


def test_empty_usda_key_skips_usda(monkeypatch):
    monkeypatch.setattr(settings, "USDA_API_KEY", "")
    with patch.object(food_search_service.httpx, "Client") as mock_client_cls:
        res = food_search_service.search_usda("egg")
        assert res == []
        mock_client_cls.assert_not_called()


def test_cache_upsert_stores_one_row_on_repeat_search(db_session, test_user_a, monkeypatch):
    monkeypatch.setattr(settings, "USDA_API_KEY", "")
    monkeypatch.setattr(settings, "FOOD_SEARCH_LOCAL_MIN_RESULTS", 10)

    off_payload = {
        "products": [
            {
                "code": "111222333",
                "product_name": "Boiled Egg",
                "brands": "EggCo",
                "serving_size": "50 g",
                "nutriments": {
                    "energy-kcal_100g": 155.0,
                    "proteins_100g": 12.6,
                    "carbohydrates_100g": 1.1,
                    "fat_100g": 10.6,
                },
            }
        ]
    }

    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.get.return_value = _mock_httpx_response(off_payload)

    with patch.object(food_search_service.httpx, "Client", return_value=mock_client):
        res1 = food_search_service.search_foods(db_session, test_user_a.user_id, "Boiled Egg")
        db_session.commit()
        res2 = food_search_service.search_foods(db_session, test_user_a.user_id, "Boiled Egg")
        db_session.commit()

    assert len(res1["results"]) == 1
    assert len(res2["results"]) == 1
    rows = db_session.query(FoodCache).filter(FoodCache.source == "off", FoodCache.source_id == "111222333").all()
    assert len(rows) == 1


def test_short_query_returns_empty_without_external_call(db_session, test_user_a):
    with patch.object(food_search_service.httpx, "Client") as mock_client_cls:
        res = food_search_service.search_foods(db_session, test_user_a.user_id, "a")
        assert res == {"results": [], "warnings": []}
        mock_client_cls.assert_not_called()


def test_custom_food_user_isolation(client, auth_headers_user_a, auth_headers_user_b, monkeypatch):
    monkeypatch.setattr(settings, "USDA_API_KEY", "")

    # User A creates a custom food
    res_create = client.post(
        "/api/v1/foods/custom",
        json={
            "name": "Alice Secret Shake",
            "brand": "Homemade",
            "kcal_100g": 200.0,
            "protein_100g": 30.0,
            "carbs_100g": 10.0,
            "fat_100g": 4.0,
            "serving_g": 250.0,
        },
        headers=auth_headers_user_a,
    )
    assert res_create.status_code == status.HTTP_201_CREATED
    created = res_create.json()
    assert created["source"] == "user"
    food_id = created["source_id"]

    # User A can list and see it
    res_list_a = client.get("/api/v1/foods/custom", headers=auth_headers_user_a)
    assert res_list_a.status_code == status.HTTP_200_OK
    assert any(item["name"] == "Alice Secret Shake" for item in res_list_a.json())

    # User B cannot see it in search (mocking external so no network)
    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.get.return_value = _mock_httpx_response({"products": []})
    with patch.object(food_search_service.httpx, "Client", return_value=mock_client):
        res_search_b = client.get("/api/v1/foods/search?q=Alice Secret Shake", headers=auth_headers_user_b)
    assert res_search_b.status_code == status.HTTP_200_OK
    assert res_search_b.json()["results"] == []

    # User B cannot delete User A's food -> returns 404
    res_del_b = client.delete(f"/api/v1/foods/custom/{food_id}", headers=auth_headers_user_b)
    assert res_del_b.status_code == status.HTTP_404_NOT_FOUND


def test_custom_food_validation_rejects_invalid(client, auth_headers_user_a):
    # Negative kcal
    res_neg = client.post(
        "/api/v1/foods/custom",
        json={
            "name": "Invalid Kcal",
            "kcal_100g": -10.0,
            "protein_100g": 10.0,
            "carbs_100g": 10.0,
            "fat_100g": 5.0,
        },
        headers=auth_headers_user_a,
    )
    assert res_neg.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY

    # Macros summing above 100
    res_macros = client.post(
        "/api/v1/foods/custom",
        json={
            "name": "Impossible Macros",
            "kcal_100g": 500.0,
            "protein_100g": 50.0,
            "carbs_100g": 40.0,
            "fat_100g": 20.0,
        },
        headers=auth_headers_user_a,
    )
    assert res_macros.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
