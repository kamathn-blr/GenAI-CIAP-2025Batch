# Public catalog integrations

These read-only endpoints expose the original fictional demo courses. No account, enrollment, progress, credential, or personal data is included. Private courses must not be added to this public dataset later.

## HTTP API

- `GET /api/v1/courses`: `{ data: [...], count }`. Each course includes metadata, lessonCount, totalMinutes, firstLessonMinutes and relative links.self/links.course. Lesson bodies are omitted from this list.
- `GET /api/v1/courses/web-foundations`: `{ data: course }`, including the public lessons and exercises.
- Unknown course: HTTP 404 with `{ "error": { "code": "COURSE_NOT_FOUND", "message": "Course not found." } }`.

GET and OPTIONS responses allow cross-origin reads with `Access-Control-Allow-Origin: *` and advertise only GET/OPTIONS. No cookies or authentication are needed. Responses have `Cache-Control: public, max-age=60`; consumers may see a cached response for up to one minute. There are no mutation endpoints.

```js
// Replace with the deployed origin; localhost works during development.
const origin = 'http://localhost:3000';
const response = await fetch(`${origin}/api/v1/courses`, { credentials: 'omit' });
if (!response.ok) throw new Error(`Catalog request failed: ${response.status}`);
const { data } = await response.json();
const detail = await fetch(new URL(data[0].links.self, origin), { credentials: 'omit' });
if (!detail.ok) throw new Error(`Course request failed: ${detail.status}`);
const { data: course } = await detail.json();
console.log(course.title, course.lessons.length);
```

## Outbound catalog webhook contract

The optional operator-triggered sender is implemented; the HTTP API itself does not send webhooks. No automatic delivery, retries, or delivery guarantee should be assumed. Configure `CATALOG_WEBHOOK_URL` and `CATALOG_WEBHOOK_SECRET` only for an intended recipient; keep both in local/server environment configuration, never client code or Git. The payload must contain public catalog data only.

The sender and receiver use these headers:

- `x-curio-id`: unique event identifier.
- `x-curio-timestamp`: Unix timestamp in whole seconds, serialized as decimal text.
- `x-curio-signature`: `sha256=` followed by the lowercase hexadecimal HMAC-SHA256 digest.

The signed message is the exact string `timestamp + '.' + eventId + '.' + rawBody`, with UTF-8 encoding and `CATALOG_WEBHOOK_SECRET` as the HMAC key. Verify against the raw HTTP body before parsing JSON; reserializing JSON changes the signed bytes. Reject malformed signatures, stale timestamps (for example, outside a five-minute tolerance), and reused event IDs. Compare equal-length digests with a timing-safe comparison and persist processed event IDs if the receiver performs side effects. Do not rely on the signature alone for replay protection. Never log the shared secret.

Use HTTPS for a real recipient. Test only against an endpoint you control, and rotate the shared secret if exposed. This is a catalog notification contract, not a payment or student-data integration.


## Send a catalog update

Set CATALOG_WEBHOOK_URL to one intended recipient HTTPS endpoint and CATALOG_WEBHOOK_SECRET to a randomly generated shared secret of at least 32 characters in .env. Run: npm run webhook:catalog -- catalog-update-001

This sends one public catalog snapshot, not an automatic student activity event. Reuse the same event ID only to retry the same unchanged snapshot. A 2xx response acknowledges HTTP receipt, not successful processing by the recipient. There is no durable queue or automatic retry. For multiple classmates, configure and send to each recipient separately with a distinct shared secret. No live destination has been configured or tested yet.

The receiver can use verifyWebhook from src/lib/webhook.ts against the raw body and the three headers before parsing JSON. Enforce a request body limit, then store the event ID transactionally with any side effect; respond successfully to already-processed valid events without repeating the effect. The helper rejects signatures more than five minutes old but does not store event IDs. Only trusted operators may configure destinations: hostname validation does not prevent DNS resolving to private addresses and is not suitable for untrusted self-service URLs.

