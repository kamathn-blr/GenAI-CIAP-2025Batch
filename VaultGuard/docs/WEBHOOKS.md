# Webhooks

VaultGuard supports outbound event delivery for `vault.updated`.

## Register

Authenticated browser session:

`POST /api/webhooks`

```json
{
  "url": "https://your-service.example/hooks/vaultguard",
  "events": ["vault.updated"]
}
```

Response: HTTP 201, webhook metadata and a `signingSecret`. Save the signing secret immediately; it is shown only once in the dashboard. Production requires HTTPS. Localhost destinations are rejected.

## Event payload

When the encrypted vault is saved, VaultGuard sends a POST request:

```json
{
  "id": "event-uuid",
  "event": "vault.updated",
  "createdAt": "2026-11-29T12:00:00.000Z",
  "data": {
    "version": 1,
    "updatedAt": "2026-11-29T12:00:00.000Z"
  }
}
```

Header: `X-VaultGuard-Signature: sha256=<hex HMAC>`

The signature is HMAC-SHA-256 over the exact raw JSON request body using the signing secret. Receivers should compare signatures in constant time, reject invalid signatures, and persist event IDs to prevent replay/duplicate processing.

## Delivery behaviour and production hardening

The current educational implementation makes a best-effort asynchronous delivery with a timeout and logs failures. It does not yet provide a durable queue, retry schedule, dead-letter queue or delivery dashboard. A production service should add those before relying on webhooks for critical workflows.
