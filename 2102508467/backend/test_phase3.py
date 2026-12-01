import unittest
import json
from unittest.mock import patch
from app import create_app, reset_rate_limits
from config import Config

MOCK_RESULT = {
    "summary": "Checks for duplicates in an array.",
    "time_complexity": {"notation": "O(n)", "reasoning": "Linear scan into set."},
    "space_complexity": {"notation": "O(n)", "reasoning": "Set storage."},
    "inefficiencies": [],
    "optimized_code": "def find_dup(arr):\n    return len(arr) != len(set(arr))",
    "optimized_time_complexity": {"notation": "O(n)", "reasoning": "Linear scan."},
    "optimized_space_complexity": {"notation": "O(n)", "reasoning": "Set storage."},
    "optimization_explanation": ["Code is already optimal."],
    "already_optimal": True,
    "assumptions": ["Elements are hashable."],
    "confidence": "high",
    "disclaimer": "AI-generated complexity analysis may be an estimate."
}

class Phase3BackendTestCase(unittest.TestCase):
    def setUp(self):
        reset_rate_limits()
        self.app = create_app()
        self.app.config['TESTING'] = True
        self.client = self.app.test_client()

    def test_01_root_endpoint(self):
        """GET / returns 200 with service metadata and docs link."""
        response = self.client.get('/')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data.get('status'), 'ok')
        self.assertEqual(data.get('docs'), '/api/docs')

    def test_02_health_endpoint(self):
        """GET /api/health should return status ok with 200."""
        response = self.client.get('/api/health')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data.get('status'), 'ok')
        self.assertEqual(data.get('service'), 'code-optimiser-backend')
        self.assertEqual(data.get('version'), '1.0.0')
        self.assertIn('ai_providers', data)
        self.assertIn('gemini', data['ai_providers'])
        self.assertIn('groq', data['ai_providers'])

    def test_03_docs_endpoint(self):
        """GET /api/docs should return 200 with list of endpoints."""
        response = self.client.get('/api/docs')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertIn('endpoints', data)
        self.assertIsInstance(data['endpoints'], list)
        self.assertGreater(len(data['endpoints']), 0)

    def test_04_unknown_path_404_json(self):
        """Request to unknown route returns structured 404 JSON."""
        response = self.client.get('/api/does-not-exist')
        self.assertEqual(response.status_code, 404)
        data = response.get_json()
        self.assertFalse(data.get('success'))
        self.assertEqual(data.get('error', {}).get('code'), 'NOT_FOUND')

    def test_05_method_not_allowed_405_json(self):
        """Sending GET to POST /api/analyze returns structured 405 JSON."""
        response = self.client.get('/api/analyze')
        self.assertEqual(response.status_code, 405)
        data = response.get_json()
        self.assertFalse(data.get('success'))
        self.assertEqual(data.get('error', {}).get('code'), 'METHOD_NOT_ALLOWED')

    def test_06_cors_headers(self):
        """CORS should allow requests originating from http://localhost:5173."""
        response = self.client.get(
            '/api/health',
            headers={'Origin': 'http://localhost:5173'}
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5173')

    def test_07_security_headers(self):
        """Response should include X-Content-Type-Options: nosniff and Cache-Control: no-store."""
        response = self.client.get('/api/health')
        self.assertEqual(response.headers.get('X-Content-Type-Options'), 'nosniff')
        self.assertEqual(response.headers.get('Cache-Control'), 'no-store')

    @patch('app.analyze_code_with_gemini', return_value=MOCK_RESULT)
    def test_08_valid_analyze_request(self, mock_gemini):
        """POST /api/analyze with valid payload should return 200 and structured result."""
        payload = {
            "language": "python",
            "code": "def find_dup(arr):\n    return len(arr) != len(set(arr))"
        }
        response = self.client.post('/api/analyze', json=payload)
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertTrue(data.get('success'))
        self.assertIn('analysis_id', data)
        self.assertIn('result', data)
        self.assertEqual(data['result']['summary'], MOCK_RESULT['summary'])

    @patch('app.analyze_code_with_gemini', return_value=MOCK_RESULT)
    def test_09_language_case_insensitive(self, mock_gemini):
        """POST /api/analyze with uppercase language should be accepted."""
        payload = {
            "language": "PYTHON",
            "code": "print('hello')"
        }
        response = self.client.post('/api/analyze', json=payload)
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data.get('language'), 'python')

    def test_10_empty_code_rejected(self):
        """POST /api/analyze with empty code should return 400 Bad Request."""
        payload = {"language": "python", "code": "   \n\t   "}
        response = self.client.post('/api/analyze', json=payload)
        self.assertEqual(response.status_code, 400)
        data = response.get_json()
        self.assertFalse(data.get('success'))
        self.assertEqual(data.get('error', {}).get('code'), 'EMPTY_CODE')

    def test_11_missing_code_rejected(self):
        """POST /api/analyze without code field should return 400 MISSING_FIELD."""
        payload = {"language": "python"}
        response = self.client.post('/api/analyze', json=payload)
        self.assertEqual(response.status_code, 400)
        data = response.get_json()
        self.assertEqual(data.get('error', {}).get('code'), 'MISSING_FIELD')

    def test_12_non_string_code_rejected(self):
        """POST /api/analyze with non-string code should return 400 INVALID_TYPE."""
        payload = {"language": "python", "code": 12345}
        response = self.client.post('/api/analyze', json=payload)
        self.assertEqual(response.status_code, 400)
        data = response.get_json()
        self.assertEqual(data.get('error', {}).get('code'), 'INVALID_TYPE')

    def test_13_code_exceeding_8000_chars_rejected(self):
        """POST /api/analyze with code > 8000 chars should return 413 Payload Too Large."""
        large_code = "x = 1\n" * 1601
        self.assertGreater(len(large_code), 8000)
        payload = {"language": "python", "code": large_code}
        response = self.client.post('/api/analyze', json=payload)
        self.assertEqual(response.status_code, 413)
        data = response.get_json()
        self.assertEqual(data.get('error', {}).get('code'), 'CODE_TOO_LONG')

    def test_14_unsupported_language_rejected(self):
        """POST /api/analyze with unsupported language should return 400 with supported list."""
        payload = {"language": "cobol", "code": "DISPLAY 'HELLO WORLD'"}
        response = self.client.post('/api/analyze', json=payload)
        self.assertEqual(response.status_code, 400)
        data = response.get_json()
        self.assertEqual(data.get('error', {}).get('code'), 'UNSUPPORTED_LANGUAGE')
        self.assertIn("python", data.get('error', {}).get('message', ''))

    def test_15_missing_json_body(self):
        """POST /api/analyze without valid JSON body returns 400 INVALID_JSON."""
        response = self.client.post(
            '/api/analyze',
            data="not-a-json-string",
            content_type='text/plain'
        )
        self.assertEqual(response.status_code, 400)
        data = response.get_json()
        self.assertEqual(data.get('error', {}).get('code'), 'INVALID_JSON')

    @patch('app.analyze_code_with_gemini', return_value=MOCK_RESULT)
    def test_16_rate_limit_exceeded(self, mock_gemini):
        """Rate limiter returns 429 when threshold exceeded."""
        client_ip = '198.51.100.5'
        headers = {'X-Forwarded-For': client_ip}
        with patch.object(Config, 'RATE_LIMIT_REQUESTS', 3):
            # Send 3 allowed requests
            for _ in range(3):
                res = self.client.post('/api/analyze', json={"language": "python", "code": "x=1"}, headers=headers)
                self.assertNotEqual(res.status_code, 429)

            # 4th request should exceed limit
            res_blocked = self.client.post('/api/analyze', json={"language": "python", "code": "x=1"}, headers=headers)
            self.assertEqual(res_blocked.status_code, 429)
            data = res_blocked.get_json()
            self.assertEqual(data.get('error', {}).get('code'), 'RATE_LIMITED')
            self.assertIn('Retry-After', res_blocked.headers)

if __name__ == '__main__':
    unittest.main()
