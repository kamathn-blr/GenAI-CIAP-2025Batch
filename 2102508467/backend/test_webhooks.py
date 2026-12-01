import unittest
import json
import hmac
import hashlib
from unittest.mock import patch, MagicMock
from app import create_app, reset_rate_limits
from webhooks import get_webhooks_file, generate_signature

MOCK_V1_RESULT = {
    "summary": "Sample snippet for webhook testing.",
    "time_complexity": {"notation": "O(1)", "reasoning": "Constant operations."},
    "space_complexity": {"notation": "O(1)", "reasoning": "No memory overhead."},
    "inefficiencies": [],
    "optimized_code": "def sample(): pass",
    "optimized_time_complexity": {"notation": "O(1)", "reasoning": "Constant operations."},
    "optimized_space_complexity": {"notation": "O(1)", "reasoning": "No memory overhead."},
    "optimization_explanation": ["Already optimal."],
    "already_optimal": True,
    "assumptions": [],
    "confidence": "high",
    "disclaimer": "AI disclaimer."
}

class WebhookIntegrationTestCase(unittest.TestCase):
    def setUp(self):
        reset_rate_limits()
        self.app = create_app()
        self.app.config['TESTING'] = True
        self.client = self.app.test_client()
        self.api_key_a = 'key_demo_secret123'    # Client: client_demo
        self.api_key_b = 'key_external_abc789'   # Client: external_app
        self.headers_a = {'Content-Type': 'application/json', 'X-API-Key': self.api_key_a}
        self.headers_b = {'Content-Type': 'application/json', 'X-API-Key': self.api_key_b}

        wh_file = get_webhooks_file()
        if wh_file.exists():
            wh_file.unlink()

    def tearDown(self):
        wh_file = get_webhooks_file()
        if wh_file.exists():
            wh_file.unlink()

    def test_01_webhook_requires_auth(self):
        """Endpoints under /api/v1/webhooks must reject requests without X-API-Key (401)."""
        res = self.client.get('/api/v1/webhooks')
        self.assertEqual(res.status_code, 401)
        res2 = self.client.post('/api/v1/webhooks', json={'url': 'https://webhook.site/demo'})
        self.assertEqual(res2.status_code, 401)

    def test_02_register_invalid_url(self):
        """Reject invalid URLs or non-HTTP schemes with HTTP 400."""
        invalid_urls = [
            "not-a-valid-url",
            "ftp://example.com/hook",
            "https://",
            ""
        ]
        for bad_url in invalid_urls:
            res = self.client.post('/api/v1/webhooks', json={'url': bad_url}, headers=self.headers_a)
            self.assertEqual(res.status_code, 400)

    def test_03_reject_http_non_localhost(self):
        """External HTTP non-localhost URLs must be rejected with HTTP 400."""
        res = self.client.post('/api/v1/webhooks', json={'url': 'http://external-site.com/hook'}, headers=self.headers_a)
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertIn("must use HTTPS", data.get('error', {}).get('message', ''))

    def test_04_reject_private_internal_ip(self):
        """Private/internal IP ranges (SSRF protection) must be rejected with HTTP 400."""
        private_urls = [
            "https://192.168.1.50/hook",
            "https://10.0.0.1/hook",
            "https://169.254.169.254/latest/meta-data"
        ]
        for priv_url in private_urls:
            res = self.client.post('/api/v1/webhooks', json={'url': priv_url}, headers=self.headers_a)
            self.assertEqual(res.status_code, 400)

    def test_05_register_and_list_webhook_masks_secret(self):
        """Registering returns secret once; listing masks secret with asterisks."""
        res = self.client.post(
            '/api/v1/webhooks',
            json={'url': 'https://webhook.site/test-uuid-1234', 'events': ['analysis.completed']},
            headers=self.headers_a
        )
        self.assertEqual(res.status_code, 201)
        data = res.get_json()
        self.assertTrue(data.get('success'))
        wh_record = data.get('webhook')
        self.assertIn('secret', wh_record)
        self.assertTrue(wh_record['secret'].startswith('whsec_'))

        # Now list webhooks
        res_list = self.client.get('/api/v1/webhooks', headers=self.headers_a)
        self.assertEqual(res_list.status_code, 200)
        list_data = res_list.get_json()
        self.assertEqual(list_data['count'], 1)
        listed_secret = list_data['webhooks'][0]['secret']
        self.assertIn('****', listed_secret)

    def test_06_delete_webhook_and_unknown_404(self):
        """Deleting a valid webhook succeeds; unknown ID returns 404."""
        reg_res = self.client.post(
            '/api/v1/webhooks',
            json={'url': 'https://webhook.site/to-delete'},
            headers=self.headers_a
        )
        wh_id = reg_res.get_json()['webhook']['id']

        del_res = self.client.delete(f'/api/v1/webhooks/{wh_id}', headers=self.headers_a)
        self.assertEqual(del_res.status_code, 200)

        # Deleting again returns 404
        del_again = self.client.delete(f'/api/v1/webhooks/{wh_id}', headers=self.headers_a)
        self.assertEqual(del_again.status_code, 404)

    def test_07_client_isolation(self):
        """Client A cannot view or delete Client B's registered webhook."""
        # Client A registers a webhook
        res_a = self.client.post(
            '/api/v1/webhooks',
            json={'url': 'https://webhook.site/client-a-hook'},
            headers=self.headers_a
        )
        wh_id_a = res_a.get_json()['webhook']['id']

        # Client B lists webhooks: should see 0
        res_list_b = self.client.get('/api/v1/webhooks', headers=self.headers_b)
        self.assertEqual(res_list_b.get_json()['count'], 0)

        # Client B attempts to delete Client A's webhook: should return 404
        res_del_b = self.client.delete(f'/api/v1/webhooks/{wh_id_a}', headers=self.headers_b)
        self.assertEqual(res_del_b.status_code, 404)

    @patch('requests.post')
    def test_08_test_endpoint_returns_delivery_result(self, mock_post):
        """POST /api/v1/webhooks/test sends webhook.test event and reports delivery status."""
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_post.return_value = mock_resp

        # Register a webhook
        reg_res = self.client.post(
            '/api/v1/webhooks',
            json={'url': 'https://webhook.site/test-listener', 'events': ['webhook.test']},
            headers=self.headers_a
        )
        wh_id = reg_res.get_json()['webhook']['id']

        # Call test endpoint
        res = self.client.post('/api/v1/webhooks/test', json={'webhook_id': wh_id}, headers=self.headers_a)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data.get('success'))
        self.assertEqual(len(data.get('deliveries', [])), 1)
        self.assertEqual(data['deliveries'][0]['status'], 'delivered')

    @patch('requests.post')
    def test_09_webhook_signature_verification(self, mock_post):
        """Verifies delivered request has HMAC-SHA256 signature matching raw payload and secret."""
        captured_calls = []
        def fake_post(url, data=None, headers=None, timeout=None):
            captured_calls.append({'url': url, 'data': data, 'headers': headers})
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            return mock_resp
        mock_post.side_effect = fake_post

        # Register webhook
        reg_res = self.client.post(
            '/api/v1/webhooks',
            json={'url': 'https://webhook.site/verify-sig', 'events': ['webhook.test']},
            headers=self.headers_a
        )
        wh_secret = reg_res.get_json()['webhook']['secret']

        # Dispatch test event
        self.client.post('/api/v1/webhooks/test', json={}, headers=self.headers_a)

        self.assertEqual(len(captured_calls), 1)
        call = captured_calls[0]
        raw_body = call['data']
        sent_sig = call['headers']['X-Webhook-Signature']

        # Re-compute expected HMAC
        expected_sig = f"sha256={hmac.new(wh_secret.encode('utf-8'), raw_body, hashlib.sha256).hexdigest()}"
        self.assertEqual(sent_sig, expected_sig)

    @patch('app.analyze_code_with_gemini', return_value=MOCK_V1_RESULT)
    @patch('requests.post')
    def test_10_analysis_triggers_webhook_payload(self, mock_post, mock_gemini):
        """Successful /api/v1/analyze automatically sends analysis.completed event."""
        captured_payloads = []
        def fake_post(url, data=None, headers=None, timeout=None):
            captured_payloads.append(json.loads(data.decode('utf-8')))
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            return mock_resp
        mock_post.side_effect = fake_post

        # Register webhook
        self.client.post(
            '/api/v1/webhooks',
            json={'url': 'https://webhook.site/analysis-listener', 'events': ['analysis.completed']},
            headers=self.headers_a
        )

        # Trigger analysis
        res = self.client.post(
            '/api/v1/analyze',
            headers=self.headers_a,
            json={'language': 'python', 'code': 'def foo(): pass'}
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(captured_payloads), 1)
        payload = captured_payloads[0]
        self.assertEqual(payload.get('event'), 'analysis.completed')
        self.assertIn('event_id', payload)
        self.assertIn('timestamp', payload)
        self.assertIn('data', payload)
        data = payload['data']
        self.assertIn('analysis_id', data)
        self.assertEqual(data.get('language'), 'python')
        self.assertEqual(data.get('time_complexity'), 'O(1)')
        self.assertEqual(data.get('optimized_time_complexity'), 'O(1)')

if __name__ == '__main__':
    unittest.main()
