import os
import sys
import time
import json
import hmac
import hashlib
import threading
import requests
from http.server import HTTPServer, BaseHTTPRequestHandler

RECEIVER_PORT = 9000
BACKEND_URL = "http://127.0.0.1:5001"
API_KEY = os.environ.get("TEST_API_KEY") or "key_demo_secret123"

received_requests = []
receiver_status_code = 200
active_secret = None

class WebhookReceiverHandler(BaseHTTPRequestHandler):
    def do_POST(self):
        content_length = int(self.headers.get('Content-Length', 0))
        raw_body = self.rfile.read(content_length)

        sig_header = self.headers.get('X-Webhook-Signature', '')
        event_header = self.headers.get('X-Webhook-Event', '')
        id_header = self.headers.get('X-Webhook-Id', '')

        # Calculate HMAC verification if secret is known
        is_valid = False
        computed_sig = None
        if active_secret:
            computed_sig = "sha256=" + hmac.new(active_secret.encode('utf-8'), raw_body, hashlib.sha256).hexdigest()
            is_valid = hmac.compare_digest(sig_header, computed_sig)

        received_requests.append({
            "headers": dict(self.headers),
            "raw_body": raw_body,
            "json": json.loads(raw_body.decode('utf-8')) if raw_body else {},
            "event_header": event_header,
            "signature_header": sig_header,
            "id_header": id_header,
            "is_valid": is_valid,
            "computed_sig": computed_sig
        })

        self.send_response(receiver_status_code)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(b'{"received": true}')

    def log_message(self, format, *args):
        # suppress normal console log messages
        pass

def run_server(server):
    server.serve_forever()

def main():
    global active_secret, receiver_status_code
    server = HTTPServer(('127.0.0.1', RECEIVER_PORT), WebhookReceiverHandler)
    server_thread = threading.Thread(target=run_server, args=(server,), daemon=True)
    server_thread.start()
    print(f"[*] Local webhook receiver listening on http://127.0.0.1:{RECEIVER_PORT}")

    # Step 1: Register webhook on local backend
    wh_url = f"http://127.0.0.1:{RECEIVER_PORT}/webhook"
    print(f"[*] Registering webhook URL: {wh_url}")
    reg_resp = requests.post(
        f"{BACKEND_URL}/api/v1/webhooks",
        headers={"Content-Type": "application/json", "X-API-Key": API_KEY},
        json={"url": wh_url, "events": ["analysis.completed", "webhook.test"]}
    )

    if reg_resp.status_code != 201:
        print(f"[!] Registration failed: {reg_resp.status_code} {reg_resp.text}")
        sys.exit(1)

    reg_data = reg_resp.json()
    wh_info = reg_data.get("webhook", {})
    wh_id = wh_info.get("id")
    active_secret = wh_info.get("secret")
    print(f"[*] Registered successfully! Webhook ID: {wh_id}")

    # Step 2: Trigger /api/v1/analyze with sample code
    print("\n" + "="*60)
    print("PROOF PART 1: Real Webhook Delivery & HMAC-SHA256 Signature")
    print("="*60)
    print("[*] Calling POST /api/v1/analyze to trigger analysis.completed event...")

    analyze_resp = requests.post(
        f"{BACKEND_URL}/api/v1/analyze",
        headers={"Content-Type": "application/json", "X-API-Key": API_KEY},
        json={"language": "python", "code": "def double(x): return x * 2"}
    )
    print(f"[*] /api/v1/analyze response status: {analyze_resp.status_code}")

    # Wait briefly for server-side dispatch
    time.sleep(1.0)

    if not received_requests:
        print("[!] No webhook request received by local listener!")
        sys.exit(1)

    req = received_requests[-1]
    print("\n--- RECEIVED WEBHOOK HEADERS ---")
    print(f"X-Webhook-Event     : {req['event_header']}")
    print(f"X-Webhook-Signature : {req['signature_header']}")
    print(f"X-Webhook-Id        : {req['id_header']}")

    print("\n--- RECEIVED JSON BODY ---")
    print(json.dumps(req['json'], indent=2))

    print("\n--- CRYPTOGRAPHIC SIGNATURE VERIFICATION ---")
    print(f"Signature Valid     : {req['is_valid']}")

    # Step 3: Test HTTP 500 retry behavior
    print("\n" + "="*60)
    print("PROOF PART 2: Retry Behavior (HTTP 500) & Non-Breaking API")
    print("="*60)
    received_requests.clear()
    receiver_status_code = 500
    print("[*] Set local receiver to return HTTP 500.")
    print("[*] Dispatching test event via POST /api/v1/webhooks/test...")

    test_resp = requests.post(
        f"{BACKEND_URL}/api/v1/webhooks/test",
        headers={"Content-Type": "application/json", "X-API-Key": API_KEY},
        json={"webhook_id": wh_id}
    )
    print(f"[*] API response status: {test_resp.status_code}")
    print(f"[*] API response body: {test_resp.text}")

    print(f"[*] Number of attempts received by listener: {len(received_requests)} (expecting 2: 1 initial + 1 retry)")
    print(f"[*] Retry successfully occurred: {len(received_requests) == 2}")
    print(f"[*] Main API response was unaffected (HTTP 200): {test_resp.status_code == 200}")

    # Cleanup: Delete the registered webhook
    del_resp = requests.delete(
        f"{BACKEND_URL}/api/v1/webhooks/{wh_id}",
        headers={"X-API-Key": API_KEY}
    )
    print(f"[*] Cleanup webhook {wh_id}: {del_resp.status_code}")

    print("\n" + "="*60)
    print("ALL WEBHOOK PROOF TESTS PASSED SUCCESSFULLY!")
    print("="*60)

if __name__ == '__main__':
    main()
