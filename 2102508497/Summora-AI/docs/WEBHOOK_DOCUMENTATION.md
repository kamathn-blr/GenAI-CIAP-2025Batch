# Summora AI – Webhook Integration & Event Guide

Summora AI supports real-time HTTP POST webhooks to notify external services when documents are uploaded, summaries finish, or notes are created.

## Supported Events

| Event Name | Description |
|---|---|
| `document.uploaded` | Triggered when a new document is uploaded and extracted |
| `summary.completed` | Triggered when an AI summarization job completes |
| `summary.failed` | Triggered if summarization fails or encounters quota error |
| `note.created` | Triggered when a new note is added to the workspace |
| `job.completed` | Triggered when an asynchronous processing job finishes |

---

## Example Webhook Payload

```json
{
  "event": "summary.completed",
  "timestamp": "2026-11-26T18:00:00.000Z",
  "data": {
    "summaryId": "s7721a9b-1188-4f90-84c1-e3f4219a1234",
    "documentId": "d290f1ee-6c54-4b01-90e6-d701748f0851",
    "title": "Quantum Computing Principles Summary",
    "summaryType": "detailed",
    "status": "completed",
    "createdAt": "2026-11-26T18:00:00.000Z"
  }
}
```

---

## Signature Verification (HMAC-SHA256)

Every request includes an `X-Summora-Signature` header containing a hex-encoded HMAC-SHA256 hash of the raw JSON body, created with your webhook secret.

### Node.js / Express Example

```javascript
const crypto = require('crypto');

function verifyWebhook(rawPayloadString, signatureHeader, secret) {
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawPayloadString)
    .digest('hex');

  const expectedBuffer = Buffer.from(expected, 'hex');
  const actualBuffer = Buffer.from(signatureHeader, 'hex');

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}
```

### Python / FastAPI Example

```python
import hmac
import hashlib

def verify_webhook(raw_payload: bytes, signature_header: str, secret: str) -> bool:
    expected = hmac.new(
        secret.encode('utf-8'),
        raw_payload,
        hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature_header)
```

---

## Security & SSRF Protection
- Summora AI enforces SSRF filters: local, loopback, link-local, and private IP blocks (`10.0.0.0/8`, `192.168.0.0/16`, `172.16.0.0/12`, `127.0.0.1`, `localhost`) are strictly blocked.
- Deliveries have an automatic 10-second timeout.
- Failed deliveries are logged with HTTP status and response message in the Webhook audit logs.
