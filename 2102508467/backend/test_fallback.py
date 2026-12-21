import unittest
import json
from unittest.mock import patch, MagicMock
from google.genai.errors import APIError
from app import create_app, reset_rate_limits
from config import Config
from gemini_service import AIAnalysisError

MOCK_GEMINI_RESULT = {
    "summary": "Gemini generated summary.",
    "time_complexity": {
        "notation": "O(n)",
        "best": "O(n)",
        "average": "O(n)",
        "worst": "O(n)",
        "case_explanation": {
            "best": "Best case linear scan.",
            "average": "Average case linear scan.",
            "worst": "Worst case linear scan."
        },
        "derivation": {
            "method": "Summation of loop costs",
            "recurrence": None,
            "steps": ["Step 1: Single loop over n items."],
            "result": "O(n)"
        },
        "line_analysis": [
            {"line": 1, "code": "for x in arr:", "cost": "O(1)", "times": "n", "total": "O(n)"}
        ],
        "reasoning": "Linear scan."
    },
    "space_complexity": {
        "notation": "O(1)",
        "worst": "O(1)",
        "auxiliary": "O(1)",
        "input_space": "O(n)",
        "derivation": ["Step 1: In-place memory."],
        "reasoning": "Constant memory."
    },
    "inefficiencies": [],
    "optimized_code": "def optimal(): pass",
    "optimized_time_complexity": {
        "notation": "O(n)",
        "best": "O(n)",
        "average": "O(n)",
        "worst": "O(n)"
    },
    "optimized_space_complexity": {
        "notation": "O(1)",
        "worst": "O(1)",
        "auxiliary": "O(1)"
    },
    "optimization_explanation": ["Already optimal."],
    "already_optimal": True,
    "assumptions": ["Valid inputs."],
    "confidence": "high"
}

MOCK_GROQ_RESULT = {
    "summary": "Groq generated fallback summary.",
    "time_complexity": {
        "notation": "O(n)",
        "best": "O(n)",
        "average": "O(n)",
        "worst": "O(n)",
        "case_explanation": {
            "best": "Groq best case linear.",
            "average": "Groq average case linear.",
            "worst": "Groq worst case linear."
        },
        "derivation": {
            "method": "Summation of loop costs",
            "recurrence": None,
            "steps": ["Step 1: Evaluated via Groq fallback."],
            "result": "O(n)"
        },
        "line_analysis": [
            {"line": 1, "code": "for x in arr:", "cost": "O(1)", "times": "n", "total": "O(n)"}
        ],
        "reasoning": "Groq verified linear scan."
    },
    "space_complexity": {
        "notation": "O(1)",
        "worst": "O(1)",
        "auxiliary": "O(1)",
        "input_space": "O(n)",
        "derivation": ["Step 1: In-place memory via Groq."],
        "reasoning": "Constant memory."
    },
    "inefficiencies": [],
    "optimized_code": "def optimal_groq(): pass",
    "optimized_time_complexity": {
        "notation": "O(n)",
        "best": "O(n)",
        "average": "O(n)",
        "worst": "O(n)"
    },
    "optimized_space_complexity": {
        "notation": "O(1)",
        "worst": "O(1)",
        "auxiliary": "O(1)"
    },
    "optimization_explanation": ["Optimized via Groq."],
    "already_optimal": True,
    "assumptions": ["Valid inputs."],
    "confidence": "high"
}

class GeminiGroqFallbackTestCase(unittest.TestCase):
    def setUp(self):
        reset_rate_limits()
        self.app = create_app()
        self.app.config['TESTING'] = True
        self.client = self.app.test_client()

    # 1. Gemini success: returns Gemini analysis
    @patch('gemini_service._call_groq_api')
    @patch('gemini_service._call_gemini_api', return_value=json.dumps(MOCK_GEMINI_RESULT))
    def test_01_gemini_success_returns_gemini_analysis(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data.get('provider'), 'gemini')
        self.assertFalse(data.get('fallback_used'))
        self.assertEqual(data['result']['summary'], MOCK_GEMINI_RESULT['summary'])

    # 2. Gemini success: Groq is not called
    @patch('gemini_service._call_groq_api')
    @patch('gemini_service._call_gemini_api', return_value=json.dumps(MOCK_GEMINI_RESULT))
    def test_02_gemini_success_groq_not_called(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 200)
        mock_groq.assert_not_called()

    # 3. Gemini 503: fallback to Groq
    @patch('gemini_service._call_groq_api', return_value=json.dumps(MOCK_GROQ_RESULT))
    @patch('gemini_service._call_gemini_api', side_effect=APIError(503, {"error": {"message": "Service Unavailable"}}))
    def test_03_gemini_503_fallback_to_groq(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data.get('provider'), 'groq')
        self.assertTrue(data.get('fallback_used'))
        self.assertEqual(data.get('fallback_reason'), 'gemini_http_503')
        self.assertEqual(mock_groq.call_count, 1)

    # 4. Gemini 429: fallback to Groq
    @patch('gemini_service._call_groq_api', return_value=json.dumps(MOCK_GROQ_RESULT))
    @patch('gemini_service._call_gemini_api', side_effect=APIError(429, {"error": {"message": "Rate Limit Exceeded"}}))
    def test_04_gemini_429_fallback_to_groq(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data.get('provider'), 'groq')
        self.assertTrue(data.get('fallback_used'))
        self.assertEqual(data.get('fallback_reason'), 'gemini_http_429')

    # 5. Gemini 500: fallback to Groq
    @patch('gemini_service._call_groq_api', return_value=json.dumps(MOCK_GROQ_RESULT))
    @patch('gemini_service._call_gemini_api', side_effect=APIError(500, {"error": {"message": "Internal Server Error"}}))
    def test_05_gemini_500_fallback_to_groq(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data.get('provider'), 'groq')
        self.assertTrue(data.get('fallback_used'))
        self.assertEqual(data.get('fallback_reason'), 'gemini_http_500')

    # 6. Gemini 502: fallback to Groq
    @patch('gemini_service._call_groq_api', return_value=json.dumps(MOCK_GROQ_RESULT))
    @patch('gemini_service._call_gemini_api', side_effect=APIError(502, {"error": {"message": "Bad Gateway"}}))
    def test_06_gemini_502_fallback_to_groq(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data.get('provider'), 'groq')
        self.assertTrue(data.get('fallback_used'))
        self.assertEqual(data.get('fallback_reason'), 'gemini_http_502')

    # 7. Gemini 504: fallback to Groq
    @patch('gemini_service._call_groq_api', return_value=json.dumps(MOCK_GROQ_RESULT))
    @patch('gemini_service._call_gemini_api', side_effect=APIError(504, {"error": {"message": "Gateway Timeout"}}))
    def test_07_gemini_504_fallback_to_groq(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data.get('provider'), 'groq')
        self.assertTrue(data.get('fallback_used'))
        self.assertEqual(data.get('fallback_reason'), 'gemini_http_504')

    # 8. Gemini timeout: fallback to Groq
    @patch('gemini_service._call_groq_api', return_value=json.dumps(MOCK_GROQ_RESULT))
    @patch('gemini_service._call_gemini_api', side_effect=Exception("Connection timed out to Gemini"))
    def test_08_gemini_timeout_fallback_to_groq(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data.get('provider'), 'groq')
        self.assertTrue(data.get('fallback_used'))
        self.assertEqual(data.get('fallback_reason'), 'gemini_timeout')

    # 9. Gemini connection error: fallback to Groq
    @patch('gemini_service._call_groq_api', return_value=json.dumps(MOCK_GROQ_RESULT))
    @patch('gemini_service._call_gemini_api', side_effect=Exception("Network connection reset by peer"))
    def test_09_gemini_connection_error_fallback_to_groq(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data.get('provider'), 'groq')
        self.assertTrue(data.get('fallback_used'))
        self.assertEqual(data.get('fallback_reason'), 'gemini_network_error')

    # 10. Gemini invalid JSON after retry: fallback to Groq
    @patch('gemini_service._call_groq_api', return_value=json.dumps(MOCK_GROQ_RESULT))
    @patch('gemini_service._call_gemini_api', return_value="invalid non-json response string")
    def test_10_gemini_invalid_json_fallback_to_groq(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data.get('provider'), 'groq')
        self.assertTrue(data.get('fallback_used'))
        self.assertEqual(data.get('fallback_reason'), 'gemini_invalid_json')

    # 11. Groq success: valid analysis returned
    # 12. Groq success: provider = groq
    # 13. Groq success: fallback_used = true
    @patch('gemini_service._call_groq_api', return_value=json.dumps(MOCK_GROQ_RESULT))
    @patch('gemini_service._call_gemini_api', side_effect=APIError(503, {"error": {"message": "Service Unavailable"}}))
    def test_11_12_13_groq_success_metadata_verified(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'def f(): pass'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data['success'])
        self.assertEqual(data['provider'], 'groq')
        self.assertTrue(data['fallback_used'])
        self.assertEqual(data['result']['summary'], MOCK_GROQ_RESULT['summary'])
        self.assertEqual(data['result']['provider'], 'groq')
        self.assertTrue(data['result']['fallback_used'])

    # 14. Both providers fail: safe AI_UNAVAILABLE response
    @patch('gemini_service._call_groq_api', side_effect=AIAnalysisError("AI_UNAVAILABLE", "Groq down", 502))
    @patch('gemini_service._call_gemini_api', side_effect=APIError(503, {"error": {"message": "Gemini down"}}))
    def test_14_both_providers_fail_returns_502(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 502)
        data = res.get_json()
        self.assertFalse(data['success'])
        self.assertEqual(data['error']['code'], 'AI_UNAVAILABLE')

    # 15. Both providers rate-limited: safe AI_RATE_LIMITED response
    @patch('gemini_service._call_groq_api', side_effect=AIAnalysisError("AI_RATE_LIMITED", "Groq rate limit", 429))
    @patch('gemini_service._call_gemini_api', side_effect=APIError(429, {"error": {"message": "Gemini rate limit"}}))
    def test_15_both_providers_rate_limited_returns_429(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 429)
        data = res.get_json()
        self.assertFalse(data['success'])
        self.assertEqual(data['error']['code'], 'AI_RATE_LIMITED')

    # 16. Groq key missing: no crash, returns Gemini error safely
    @patch.object(Config, 'GROQ_API_KEY', '')
    @patch('gemini_service._call_gemini_api', side_effect=APIError(503, {"error": {"message": "Service Unavailable"}}))
    def test_16_groq_key_missing_no_crash(self, mock_gemini):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 502)
        data = res.get_json()
        self.assertEqual(data['error']['code'], 'AI_UNAVAILABLE')

    # 17. Groq invalid JSON: safe failure
    @patch('gemini_service._call_groq_api', return_value="invalid non json from groq")
    @patch('gemini_service._call_gemini_api', side_effect=APIError(503, {"error": {"message": "Service Unavailable"}}))
    def test_17_groq_invalid_json_safe_failure(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 502)
        data = res.get_json()
        self.assertFalse(data['success'])
        self.assertEqual(data['error']['code'], 'AI_UNAVAILABLE')

    # 18. Empty code: existing 400 error (validation runs before AI)
    @patch('gemini_service._call_gemini_api')
    @patch('gemini_service._call_groq_api')
    def test_18_empty_code_rejected_no_ai_called(self, mock_groq, mock_gemini):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': '   '})
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertEqual(data['error']['code'], 'EMPTY_CODE')
        mock_gemini.assert_not_called()
        mock_groq.assert_not_called()

    # 19. Code exceeds character limit: existing 413 error
    @patch('gemini_service._call_gemini_api')
    @patch('gemini_service._call_groq_api')
    def test_19_code_too_long_rejected_no_ai_called(self, mock_groq, mock_gemini):
        long_code = "x = 1\n" * 1650
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': long_code})
        self.assertEqual(res.status_code, 413)
        data = res.get_json()
        self.assertEqual(data['error']['code'], 'CODE_TOO_LONG')
        mock_gemini.assert_not_called()
        mock_groq.assert_not_called()

    # 20. Invalid language: existing validation error
    @patch('gemini_service._call_gemini_api')
    @patch('gemini_service._call_groq_api')
    def test_20_invalid_language_rejected_no_ai_called(self, mock_groq, mock_gemini):
        res = self.client.post('/api/analyze', json={'language': 'fortran', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertEqual(data['error']['code'], 'UNSUPPORTED_LANGUAGE')
        mock_gemini.assert_not_called()
        mock_groq.assert_not_called()

    # 21. API authentication failure: existing behavior preserved
    def test_21_v1_api_auth_failure_missing_key(self):
        res = self.client.post('/api/v1/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 401)
        data = res.get_json()
        self.assertEqual(data['error']['code'], 'AUTH_KEY_MISSING')

    # 22. Secrets do not appear in responses or logs
    @patch('gemini_service._call_groq_api', return_value=json.dumps(MOCK_GROQ_RESULT))
    @patch('gemini_service._call_gemini_api', side_effect=APIError(503, {"error": {"message": "Service Unavailable"}}))
    def test_22_secrets_never_appear_in_response(self, mock_gemini, mock_groq):
        res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
        self.assertEqual(res.status_code, 200)
        body = res.get_data(as_text=True)
        self.assertNotIn(Config.GROQ_API_KEY, body)
        if Config.GEMINI_API_KEY:
            self.assertNotIn(Config.GEMINI_API_KEY, body)

    # 23. Health endpoint returns provider booleans without keys
    def test_23_health_endpoint_returns_provider_booleans(self):
        res = self.client.get('/api/health')
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data.get('status'), 'ok')
        self.assertIn('ai_providers', data)
        providers = data['ai_providers']
        self.assertIsInstance(providers.get('gemini'), bool)
        self.assertIsInstance(providers.get('groq'), bool)
        # Ensure no key values leaked
        body = res.get_data(as_text=True)
        self.assertNotIn('AIza', body)
        self.assertNotIn('gsk_', body)

    # 24. AI_FALLBACK_ENABLED=False is respected (Gemini fails, Groq is NOT called)
    @patch('gemini_service._call_groq_api')
    @patch('gemini_service._call_gemini_api', side_effect=APIError(503, {"error": {"message": "Service Unavailable"}}))
    def test_24_fallback_disabled_groq_not_called(self, mock_gemini, mock_groq):
        with patch.object(Config, 'AI_FALLBACK_ENABLED', False):
            res = self.client.post('/api/analyze', json={'language': 'python', 'code': 'x = 1'})
            self.assertEqual(res.status_code, 502)
            mock_groq.assert_not_called()
            data = res.get_json()
            self.assertFalse(data['success'])
            self.assertEqual(data['error']['code'], 'AI_UNAVAILABLE')

if __name__ == '__main__':
    unittest.main()
