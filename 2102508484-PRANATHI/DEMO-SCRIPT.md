# 3-minute faculty demo script

1. **Problem (20 sec):** “People often compare transport options manually. RouteSutra brings route trade-offs, estimated fares and AI explanations into one interface.”
2. **Frontend (45 sec):** Enter Indiranagar → Majestic, choose Balanced and 1 passenger. Generate the three options. Select Cheapest and show how the ordering changes. Change passenger count to show fare scaling.
3. **GenAI (35 sec):** Point out the AI badge and summary/tips. Explain that the browser calls `/api/plan`, and the server calls Gemini directly; the key is never sent to the browser. If no key/network is available, fallback mode is clearly labelled.
4. **API (35 sec):** Open `/docs`, show `/api/v1/plan`, authentication and OpenAPI. Explain `X-API-Key` and status codes.
5. **Webhook (30 sec):** Explain `/api/webhooks/subscribe` and `/api/webhooks/test`, JSON event and HMAC signature.
6. **Honesty & future scope (15 sec):** “This prototype uses illustrative estimates, not live BMTC/BMRCL feeds. My next iteration would integrate official GTFS/operator data.”

## Common viva questions
- **Why Gemini?** It generates contextual summaries and travel tips from structured route options, while deterministic code handles estimates.
- **Why server-side API call?** To protect the Gemini key and control request validation.
- **What is an API?** A defined interface that lets another application request RouteSutra functionality.
- **What is a webhook?** An HTTP callback that sends an event to another service when an event occurs.
- **Why API-key authentication?** It identifies and restricts external clients calling protected endpoints.
- **What is HMAC?** A keyed hash used to help a receiver verify that a webhook payload was signed with a shared secret.
- **What are limitations?** No live transit feeds, no route geometry or traffic data, illustrative fare/time calculations, and demo webhook subscriptions are not persisted.
