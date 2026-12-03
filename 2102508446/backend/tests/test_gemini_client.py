import pytest
from unittest.mock import patch, MagicMock
from app.ai.gemini_client import (
    generate_content,
    GeminiError,
    GeminiAuthError,
    GeminiModelNotFoundError,
    GeminiRateLimitError,
    GeminiSafetyBlockError
)

def test_gemini_client_success():
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "candidates": [
            {
                "content": {
                    "parts": [{"text": "AI is simulated human intelligence."}]
                },
                "finishReason": "STOP"
            }
        ]
    }
    with patch("requests.post", return_value=mock_resp):
        res = generate_content("What is AI?", api_key="test_key")
        assert res == "AI is simulated human intelligence."

def test_gemini_client_missing_api_key():
    with patch.dict("os.environ", {"GEMINI_API_KEY": ""}):
        with pytest.raises(GeminiAuthError) as exc_info:
            generate_content("Hello", api_key="")
        assert "Gemini API key is not configured" in str(exc_info.value)

def test_gemini_client_auth_error_401():
    mock_resp = MagicMock()
    mock_resp.status_code = 401
    mock_resp.json.return_value = {"error": {"message": "API key not valid"}}
    with patch("requests.post", return_value=mock_resp):
        with pytest.raises(GeminiAuthError) as exc_info:
            generate_content("Hello", api_key="invalid_key")
        assert "authentication failed (HTTP 401)" in str(exc_info.value)

def test_gemini_client_model_not_found_404():
    mock_resp = MagicMock()
    mock_resp.status_code = 404
    mock_resp.json.return_value = {"error": {"message": "Model not found"}}
    with patch("requests.post", return_value=mock_resp):
        with pytest.raises(GeminiModelNotFoundError) as exc_info:
            generate_content("Hello", api_key="test_key", model="gemini-flash-lite-latest")
        assert "was not found (HTTP 404)" in str(exc_info.value)

def test_gemini_client_safety_block():
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "candidates": [
            {
                "content": {"parts": []},
                "finishReason": "SAFETY"
            }
        ]
    }
    with patch("requests.post", return_value=mock_resp):
        with pytest.raises(GeminiSafetyBlockError) as exc_info:
            generate_content("Dangerous content", api_key="test_key")
        assert "safety filter" in str(exc_info.value)

def test_gemini_client_empty_response():
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "candidates": [
            {
                "content": {"parts": [{"text": "   "}]},
                "finishReason": "STOP"
            }
        ]
    }
    with patch("requests.post", return_value=mock_resp):
        with pytest.raises(GeminiError) as exc_info:
            generate_content("Hello", api_key="test_key")
        assert "empty response" in str(exc_info.value)
