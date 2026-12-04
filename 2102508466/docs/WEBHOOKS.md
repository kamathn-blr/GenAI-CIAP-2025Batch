# Webhooks

Register a destination with `POST /api/webhooks`:

```json
{"url":"https://example.com/nutrimate-hook","events":["meal_plan.created"]}
```

Supported events are `meal_plan.created` (plan generation), `meal_plan.updated` (meal swap), and `progress.logged` (progress entry saved). Subscriptions are scoped to the authenticated account or individual API key identity.

Each request sends JSON with `id`, `event`, `created_at`, and `data`, plus `X-Webhook-Event` and `X-Webhook-Signature`. The signature is `sha256=` followed by the lowercase hexadecimal HMAC-SHA256 of the exact UTF-8 request body using `WEBHOOK_SECRET`.

Verify the raw request bytes before parsing JSON. Compare signatures in constant time. Respond with any `2xx` status. Delivery attempts retry up to three times with short backoff; the API response includes delivery status, and individual attempts are recorded in private persistent storage. A scheduled retry queue is not configured, so retries happen only during the originating request. Production destinations must use HTTPS. Avoid destinations that redirect or resolve to private network addresses; only register endpoints you control.
