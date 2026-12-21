# Northstar Student Support API v1

Interactive documentation: run the site and visit `/docs`. The canonical OpenAPI 3.0 spec is `GET /api/v1/openapi.json` and is also in `/openapi.json`.

## Authentication and responses

API keys use `Authorization: Bearer ciap_live_<prefix>_<secret>` or `X-API-Key`. Keys are created by an administrator at `/api/v1/api-keys`; the full key is returned once. Required scopes are `chat:write`, `kb:read`, `tickets:write`, `tickets:read`, and `webhooks:manage`. Browser sessions use the httpOnly `ciap_session` cookie. List responses use `{ "data": ..., "meta": { "requestId": ... } }`; errors use `{ "error": { "code": ..., "message": ... } }`. Every response has `X-Request-Id`.

## Examples

Set `BASE=https://your-domain.example/api/v1` and `KEY=ciap_live_...` before running examples.

```sh
curl -H "Authorization: Bearer $KEY" "$BASE/faqs?q=scholarship&page=1&limit=10"
curl -H "Authorization: Bearer $KEY" "$BASE/faqs/ENTRY_ID"
curl -H "Authorization: Bearer $KEY" "$BASE/departments"
curl -H "Authorization: Bearer $KEY" "$BASE/programs"
curl -H "Authorization: Bearer $KEY" "$BASE/calendar"
curl -H "Authorization: Bearer $KEY" "$BASE/contacts"
curl -X POST -H "Authorization: Bearer $KEY" -H 'Content-Type: application/json' -d '{"question":"How can I apply for a scholarship?"}' "$BASE/chat"
curl -X POST -H "Authorization: Bearer $KEY" -H 'Content-Type: application/json' -d '{"subject":"Residence Wi-Fi issue","description":"Wi-Fi disconnects every evening in my room."}' "$BASE/tickets"
curl -H "Authorization: Bearer $KEY" "$BASE/tickets?page=1&limit=20"
curl -H "Authorization: Bearer $KEY" "$BASE/tickets/TICKET_ID"
curl -X PATCH -H "Authorization: Bearer $KEY" -H 'Content-Type: application/json' -d '{"status":"IN_PROGRESS"}' "$BASE/tickets/TICKET_ID"
curl -X POST -H "Authorization: Bearer $KEY" "$BASE/tickets/TICKET_ID/draft-reply"
curl -H "Authorization: Bearer $KEY" "$BASE/webhooks"
curl -X POST -H "Authorization: Bearer $KEY" -H 'Content-Type: application/json' -d '{"url":"https://receiver.example/events","events":["ticket.created","webhook.test"]}' "$BASE/webhooks"
curl -X DELETE -H "Authorization: Bearer $KEY" "$BASE/webhooks/WEBHOOK_ID"
curl -X POST -H "Authorization: Bearer $KEY" "$BASE/webhooks/WEBHOOK_ID/test"
curl -H "Authorization: Bearer $KEY" "$BASE/webhooks/WEBHOOK_ID/deliveries"
curl -H "Authorization: Bearer $KEY" "$BASE/api-keys"
curl -X POST -H "Authorization: Bearer $KEY" -H 'Content-Type: application/json' -d '{"name":"Faculty demo","scopes":["kb:read","chat:write"]}' "$BASE/api-keys"
curl -X DELETE -H "Authorization: Bearer $KEY" "$BASE/api-keys/API_KEY_ID"
curl "$BASE/health"
curl "$BASE/openapi.json"
```

Incoming webhook requests use `/api/v1/webhooks/incoming`, `X-Webhook-Timestamp` (Unix seconds), and `X-Webhook-Signature: sha256=...`. The signature is HMAC-SHA256 of `timestamp + "." + rawBody` with `WEBHOOK_SIGNING_FALLBACK_SECRET`; requests older than five minutes and duplicate event ids are rejected.

Admin key and knowledge-base management (use the administrator's signed browser session cookie):

```sh
curl -b cookies.txt "$BASE/api-keys"
curl -b cookies.txt -X POST -H 'Content-Type: application/json' -d '{"name":"Demo client","scopes":["kb:read","chat:write"]}' "$BASE/api-keys"
curl -b cookies.txt -X DELETE "$BASE/api-keys/KEY_ID"
curl -b cookies.txt "$BASE/admin/kb"
curl -b cookies.txt -X POST -H 'Content-Type: application/json' -d '{"title":"Aid deadline","content":"Apply by June 30.","category":"Scholarships"}' "$BASE/admin/kb"
curl -b cookies.txt -X POST -H 'Content-Type: application/json' -d '{"policyText":"Students submit the aid form by June 30."}' "$BASE/admin/kb"
curl -b cookies.txt -X PATCH -H 'Content-Type: application/json' -d '{"published":false}' "$BASE/admin/kb/ENTRY_ID"
curl -b cookies.txt -X DELETE "$BASE/admin/kb/ENTRY_ID"
curl -b cookies.txt "$BASE/webhooks/WEBHOOK_ID"
```

The health endpoint is public. Browser admin tasks use a signed session cookie. A per-key in-memory limiter allows 60 requests per minute; on serverless instances counters are not globally shared, so use a managed rate limiter for production scale.
