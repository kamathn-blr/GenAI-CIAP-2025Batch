import unittest
import json
from unittest.mock import patch
from app import create_app, reset_rate_limits

MOCK_RESULT = {
    "summary": "Computes square of a number.",
    "time_complexity": {"notation": "O(1)", "reasoning": "Single multiplication operation."},
    "space_complexity": {"notation": "O(1)", "reasoning": "No extra memory."},
    "inefficiencies": [],
    "optimized_code": "def square(n):\n    return n * n",
    "optimized_time_complexity": {"notation": "O(1)", "reasoning": "Constant time."},
    "optimized_space_complexity": {"notation": "O(1)", "reasoning": "Constant space."},
    "optimization_explanation": ["Code is already optimal."],
    "already_optimal": True,
    "assumptions": [],
    "confidence": "high",
    "disclaimer": "AI-generated complexity analysis may be an estimate."
}

class ApiKeyAuthenticationTestCase(unittest.TestCase):
    def setUp(self):
        reset_rate_limits()
        self.app = create_app()
        self.app.config['TESTING'] = True
        self.client = self.app.test_client()
        self.valid_key = 'key_demo_secret123'
        self.invalid_key = 'wrong_secret_key_999'

    def test_01_missing_api_key_rejected(self):
        """Request to /api/v1/analyze without X-API-Key header should return HTTP 401 AUTH_KEY_MISSING."""
        res = self.client.post(
            '/api/v1/analyze',
            json={'language': 'python', 'code': 'print(1)'}
        )
        self.assertEqual(res.status_code, 401)
        data = res.get_json()
        self.assertFalse(data.get('success'))
        self.assertEqual(data.get('error', {}).get('code'), 'AUTH_KEY_MISSING')

    def test_02_invalid_api_key_rejected(self):
        """Request to /api/v1/analyze with invalid X-API-Key should return HTTP 403 AUTH_KEY_INVALID."""
        res = self.client.post(
            '/api/v1/analyze',
            headers={'X-API-Key': self.invalid_key},
            json={'language': 'python', 'code': 'print(1)'}
        )
        self.assertEqual(res.status_code, 403)
        data = res.get_json()
        self.assertFalse(data.get('success'))
        self.assertEqual(data.get('error', {}).get('code'), 'AUTH_KEY_INVALID')

    @patch('app.analyze_code_with_gemini', return_value=MOCK_RESULT)
    def test_03_valid_api_key_authorized(self, mock_gemini):
        """Request to /api/v1/analyze with valid X-API-Key should return HTTP 200."""
        snippet = "def square(n):\n    return n * n"
        res = self.client.post(
            '/api/v1/analyze',
            headers={'X-API-Key': self.valid_key},
            json={'language': 'python', 'code': snippet}
        )
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data.get('success'))
        self.assertIn('result', data)
        self.assertEqual(data.get('language'), 'python')

    def test_04_validation_error_with_valid_auth(self):
        """Valid key + invalid input (empty code) should return HTTP 400 from validator."""
        res = self.client.post(
            '/api/v1/analyze',
            headers={'X-API-Key': self.valid_key},
            json={'language': 'python', 'code': '   '}
        )
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertFalse(data.get('success'))
        self.assertEqual(data.get('error', {}).get('code'), 'EMPTY_CODE')

    @patch('app.analyze_code_with_gemini', return_value=MOCK_RESULT)
    def test_05_website_endpoint_unaffected(self, mock_gemini):
        """Website endpoint /api/analyze must remain accessible without API keys."""
        snippet = "def cube(n):\n    return n * n * n"
        res = self.client.post(
            '/api/analyze',
            json={'language': 'python', 'code': snippet}
        )
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data.get('success'))

    def test_06_health_endpoint_unaffected(self):
        """Health endpoint /api/health must remain accessible without API keys."""
        res = self.client.get('/api/health')
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data.get('status'), 'ok')

if __name__ == '__main__':
    unittest.main()
