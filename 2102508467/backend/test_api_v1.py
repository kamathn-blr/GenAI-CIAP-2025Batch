import unittest
import json
from unittest.mock import patch
from app import create_app, reset_rate_limits

MOCK_V1_RESULT = {
    "summary": "Calculates sum of numbers from 0 to n.",
    "time_complexity": {"notation": "O(n)", "reasoning": "Single loop running n+1 times."},
    "space_complexity": {"notation": "O(1)", "reasoning": "Accumulator variable only."},
    "inefficiencies": ["Can be computed in O(1) using Gauss formula n*(n+1)//2."],
    "optimized_code": "def sum_to_n(n):\n    return n * (n + 1) // 2",
    "optimized_time_complexity": {"notation": "O(1)", "reasoning": "Constant arithmetic operations."},
    "optimized_space_complexity": {"notation": "O(1)", "reasoning": "Constant space."},
    "optimization_explanation": ["Used closed-form arithmetic progression formula."],
    "already_optimal": False,
    "assumptions": ["n is a non-negative integer."],
    "confidence": "high",
    "disclaimer": "AI-generated complexity analysis may be an estimate."
}

class ApiV1TestCase(unittest.TestCase):
    def setUp(self):
        reset_rate_limits()
        self.app = create_app()
        self.app.config['TESTING'] = True
        self.client = self.app.test_client()

    def test_01_v1_empty_code_rejected(self):
        """POST /api/v1/analyze should reject empty code with HTTP 400 when authenticated."""
        res = self.client.post(
            '/api/v1/analyze',
            headers={'X-API-Key': 'key_demo_secret123'},
            json={'language': 'python', 'code': '   '}
        )
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertFalse(data.get('success'))
        self.assertEqual(data.get('error', {}).get('code'), 'EMPTY_CODE')

    def test_02_v1_unsupported_language_rejected(self):
        """POST /api/v1/analyze should reject unsupported language with HTTP 400 when authenticated."""
        res = self.client.post(
            '/api/v1/analyze',
            headers={'X-API-Key': 'key_demo_secret123'},
            json={'language': 'pascal', 'code': 'program Hello; begin end.'}
        )
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertFalse(data.get('success'))
        self.assertEqual(data.get('error', {}).get('code'), 'UNSUPPORTED_LANGUAGE')

    def test_03_v1_code_too_long_rejected(self):
        """POST /api/v1/analyze should reject code > 8000 chars with HTTP 413 when authenticated."""
        long_code = "print('hello world')\n" * 500  # > 10,000 characters
        self.assertGreater(len(long_code), 8000)
        res = self.client.post(
            '/api/v1/analyze',
            headers={'X-API-Key': 'key_demo_secret123'},
            json={'language': 'python', 'code': long_code}
        )
        self.assertEqual(res.status_code, 413)
        data = res.get_json()
        self.assertFalse(data.get('success'))
        self.assertEqual(data.get('error', {}).get('code'), 'CODE_TOO_LONG')

    def test_04_v1_invalid_json_rejected(self):
        """POST /api/v1/analyze should reject non-JSON payloads with HTTP 400 when authenticated."""
        res = self.client.post(
            '/api/v1/analyze',
            headers={'X-API-Key': 'key_demo_secret123'},
            data="not-a-valid-json",
            content_type='text/plain'
        )
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertFalse(data.get('success'))
        self.assertEqual(data.get('error', {}).get('code'), 'INVALID_JSON')

    @patch('app.analyze_code_with_gemini', return_value=MOCK_V1_RESULT)
    def test_05_v1_successful_gemini_analysis(self, mock_gemini):
        """POST /api/v1/analyze should return 200 with structured analysis matching schema."""
        snippet = "def sum_to_n(n):\n    total = 0\n    for i in range(n + 1):\n        total += i\n    return total"
        res = self.client.post(
            '/api/v1/analyze',
            headers={'X-API-Key': 'key_demo_secret123'},
            json={'language': 'python', 'code': snippet}
        )
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data.get('success'))
        self.assertIn('analysis_id', data)
        self.assertEqual(data.get('language'), 'python')

        # Check result structure
        result = data.get('result', {})
        self.assertIn('summary', result)
        self.assertIn('time_complexity', result)
        self.assertIn('space_complexity', result)
        self.assertIn('notation', result['time_complexity'])
        self.assertIn('reasoning', result['time_complexity'])
        self.assertIn('notation', result['space_complexity'])
        self.assertIn('reasoning', result['space_complexity'])
        self.assertIn('inefficiencies', result)
        self.assertIn('optimized_code', result)
        self.assertIn('already_optimal', result)

    @patch('app.analyze_code_with_gemini', return_value=MOCK_V1_RESULT)
    def test_06_website_endpoint_still_functional(self, mock_gemini):
        """Verify that existing /api/analyze endpoint continues to work identically."""
        snippet = "def is_positive(x):\n    return x > 0"
        res = self.client.post(
            '/api/analyze',
            json={'language': 'python', 'code': snippet}
        )
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data.get('success'))
        self.assertIn('result', data)

if __name__ == '__main__':
    unittest.main()
