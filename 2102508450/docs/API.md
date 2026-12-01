# IIN External API and Webhooks

Base URL: `https://YOUR_DEPLOYMENT_HOST/api/v1`

All `/api/v1` requests require the server-side `API_KEY`. Send it as `Authorization: Bearer <API_KEY>` (recommended) or `X-API-Key: <API_KEY>`. Keep the key in the calling server's environment; never put it in browser JavaScript or commit it. Requests without a configured key return `503`; missing or invalid keys return `401`; invalid JSON or fields return `400`; rate-limited requests return `429` with `Retry-After`. The single configured API key is limited to 120 calls per minute per server process.

All request and response bodies are JSON. Dates use `YYYY-MM-DD`; times use 24-hour `HH:mm`. IDs are returned by create operations. Persistence requires the configured Upstash Redis service; without Redis, the API identifies responses with `demoMode: true` and data is temporary.

## AI command interpretation

`POST /api/v1/commands` runs the same Gemini-backed structured command interpreter as the app. It returns an action; it does not automatically execute destructive actions.

```json
{ "message": "Remind me tomorrow at 8 AM to submit my assignment", "timezone": "Asia/Kolkata" }
```

Success: `200` with `{ "action": { ... }, "aiEnabled": true, "demoMode": false }`. When Gemini is not configured, the built-in parser is used and `aiEnabled` is `false`.

## Reminders

- `GET /api/v1/reminders` — list reminders (`200`).
- `POST /api/v1/reminders` — create (`201`). Required: `title`, `date`, `time`. Optional: `description`, `priority` (`Low|Normal|High|Urgent`), `status` (`Upcoming|Completed`), `channels` (`Web|Telegram|WhatsApp`), `category`, `id`.
- `GET /api/v1/reminders/{id}` — get one (`200`, `404`).
- `PATCH /api/v1/reminders/{id}` — update supplied fields (`200`, `400`, `404`).
- `DELETE /api/v1/reminders/{id}` — delete (`200`, `404`).

## Notes

- `GET /api/v1/notes` — list notes (`200`).
- `POST /api/v1/notes` — create (`201`). Required: `title`. Optional: `content`, `category` (`Academic|Personal|Finance|Work|Events|Other`), `priority`, `pinned`, `id`.
- `GET /api/v1/notes/{id}`, `PATCH /api/v1/notes/{id}`, `DELETE /api/v1/notes/{id}` — read, update, or delete (`200`; `400` for invalid updates; `404` if absent).

## Outbound webhooks

Register a public HTTPS callback:

```http
POST /api/v1/webhooks
Authorization: Bearer <API_KEY>
Content-Type: application/json
```

```json
{ "url": "https://example.com/hooks/iin", "events": ["reminder.created", "reminder.updated", "reminder.deleted"] }
```

The server returns `201` and a generated signing secret once. Save it securely; it is not returned again. Callback URLs must use HTTPS on port 443, cannot contain credentials, and obvious local/private addresses are rejected. `GET /api/v1/webhooks` lists registrations without secrets. `DELETE /api/v1/webhooks/{id}` removes a registration. `GET /api/v1/webhook-deliveries` returns the latest 100 delivery outcomes.

Supported events: `reminder.created`, `reminder.updated`, `reminder.deleted`, `note.created`, `note.updated`, `note.deleted`, `command.interpreted`, and `notification.sent`.

Each callback receives a JSON object:

```json
{
  "id": "delivery-id",
  "event": "reminder.created",
  "timestamp": "2026-12-02T10:00:00.000Z",
  "data": { "id": "reminder-id", "title": "Submit assignment" }
}
```

Headers include `X-IIN-Event`, `X-IIN-Delivery`, `X-IIN-Timestamp`, and `X-IIN-Signature`. The signature is `sha256=` plus the lowercase hex HMAC-SHA256 of `<timestamp>.<raw request body>` using the registration secret. Receivers should compare signatures in constant time and reject timestamps more than five minutes old. IIN treats any `2xx` as delivered, records the HTTP status, applies a five-second timeout, and does not retry failed deliveries automatically. A webhook outage does not change the result of the primary reminder/note operation.

## Existing provider webhooks

- Telegram sends `POST /api/telegram/webhook`; requests are checked against `TELEGRAM_WEBHOOK_SECRET` in `X-Telegram-Bot-Api-Secret-Token`.
- WhatsApp verifies `GET /api/whatsapp/webhook` with `WHATSAPP_VERIFY_TOKEN` and validates POST signatures with `WHATSAPP_APP_SECRET`.
- `POST /api/cron/notifications` requires `Authorization: Bearer <CRON_SECRET>` and returns `401` when invalid.

## Example

```bash
curl -X POST "$IIN_BASE_URL/api/v1/reminders" \
  -H "Authorization: Bearer $IIN_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title":"Submit DBMS assignment","date":"2026-12-03","time":"08:00","priority":"High","channels":["Web"]}'
```

## Error response

```json
{ "error": "Invalid reminder.", "details": { "formErrors": [], "fieldErrors": { "time": ["Invalid"] } } }
```
