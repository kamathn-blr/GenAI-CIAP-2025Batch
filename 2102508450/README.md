# Important Information Notifier (IIN)

A small dark themed reminder and notes dashboard built with Next.js, TypeScript, and Tailwind-free CSS. The browser UI works immediately in demo mode and saves its data in local storage. Server APIs use Upstash Redis when configured; credentials are never sent to browser code.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Without credentials, the app labels itself **Demo mode**. Reminder and note edits persist in that browser. The AI command route uses a lightweight parser until `GEMINI_API_KEY` is provided.

## Configuration

- **External API:** set `API_KEY` to a unique random value (for example, generate one with `openssl rand -hex 32`). External clients authenticate with `Authorization: Bearer <API_KEY>`. Keep it server-side and configure it in Render's environment settings; do not put it in frontend code or commit it. The versioned API is documented in [`docs/API.md`](docs/API.md).
- **Redis:** set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Server API data is stored as Redis sets and per-item keys. Without both values, API routes use temporary in-memory storage.
- **Gemini:** set `GEMINI_API_KEY`; optionally set `GEMINI_MODEL`. Calls are server-side through `POST /api/ai/command`.
- **Telegram:** set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET`. Create a link code with `POST /api/telegram/link-code`, then send `/start CODE` to the bot. Configure the Telegram webhook URL as `https://YOUR_HOST/api/telegram/webhook` and its secret token header.
- **WhatsApp:** set `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` to enable `POST /api/whatsapp/send`. Set optional `WHATSAPP_RECIPIENT_PHONE` for scheduled reminder delivery. Configure Meta's webhook at `/api/whatsapp/webhook` with `WHATSAPP_VERIFY_TOKEN`.
- **Google Calendar:** configure the OAuth client and make sure `GOOGLE_REDIRECT_URI` exactly matches the redirect URI registered in Google Cloud Console. OAuth, token refresh, event listing, and event creation are supported; Redis is needed to persist connection tokens.

## Reminder scheduler

Trigger `POST /api/cron/notifications` with `Authorization: Bearer $CRON_SECRET`. Set `CRON_SECRET` before exposing the endpoint. A deployment cron can call it once per minute; locally, trigger it manually with:

```bash
curl -X POST http://localhost:3000/api/cron/notifications \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

The scheduler tracks delivery per channel and logs attempts in Redis. Telegram delivery requires a linked Telegram chat. Scheduled WhatsApp delivery requires `WHATSAPP_RECIPIENT_PHONE`.

## Telegram local demo setup

1. Start the app with `npm run dev`.
2. In another terminal, expose port 3000 through a public HTTPS tunnel (for example, install `cloudflared` and run `cloudflared tunnel --url http://localhost:3000`). Keep the tunnel running. Telegram cannot call `localhost`; its webhook needs a public HTTPS URL.
3. Copy the HTTPS hostname printed by the tunnel and run `npm run telegram:webhook -- https://YOUR-TUNNEL-HOST`. This reads the bot token and webhook secret from `.env`, configures `https://YOUR-TUNNEL-HOST/api/telegram/webhook`, and does not print the token.
4. In the IIN app, open **Integrations** and click **Generate link code** on the Telegram card.
5. Open your bot in Telegram and send `/start CODE`, replacing `CODE` with the code shown by IIN. Refresh the Integrations page; Telegram should show **CONNECTED**.
6. Create a reminder through the AI command with a Telegram channel and a time a minute or two ahead. To trigger the scheduler locally, run `npm run cron:once` after that time. Keep both the app and tunnel running.

Telegram requires a reachable HTTPS webhook. The official docs describe the webhook requirements and `setWebhook` method: [Telegram webhook guide](https://core.telegram.org/bots/webhooks). Bot tokens are managed through [@BotFather](https://core.telegram.org/bots/features#botfather).

## Main API routes

- `POST /api/ai/command`
- `GET/POST /api/reminders`, `PATCH/DELETE /api/reminders/:id`, `POST /api/reminders/:id/complete`, `POST /api/reminders/:id/snooze`
- `GET/POST /api/notes`, `PATCH/DELETE /api/notes/:id`
- `POST /api/telegram/link-code`, `POST /api/telegram/webhook`, `POST /api/telegram/test`
- `POST /api/whatsapp/send`
- `POST /api/cron/notifications`

External applications should use the authenticated, versioned API under `/api/v1`. It provides command interpretation, reminder/note CRUD, webhook subscription management, and delivery history. See [`docs/API.md`](docs/API.md) for JSON schemas, status codes, authentication, and webhook signature verification; [`docs/openapi.yaml`](docs/openapi.yaml) is the OpenAPI 3.1 specification.

Run `npm run build` for production compilation and type checking.
