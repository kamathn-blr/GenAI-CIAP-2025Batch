# HealthMate

Healthcare appointment & medication reminder web app with a Gemini assistant, health-report tracking, a public API and webhooks. Built with Next.js, Supabase and Vercel.

## Features

| Requirement | Where |
|---|---|
| Patient dashboard (appointments, medications, reminders) | `/` |
| Appointment management (add / edit / cancel) | `/appointments` |
| Medication management (name, dosage, frequency, start/end dates) | `/medications` |
| Reminder system (on screen + email) | `/reminders`, daily email, instant change emails |
| AI assistant (Gemini) that knows your profile, schedule and latest results | `/assistant` |
| Report upload (PDF or screenshot) → AI reads values → you confirm → tracked | `/health-records` |
| Vitals (BP, sugar, weight, height…) with previous vs now trends | `/vitals` |
| Patient profile filled at first sign-in (height, weight, medications…) | `/profile` |
| REST API for external apps | `/api/appointments`, `/api/medications` |
| Webhooks (signed, retried, logged) | `/api/webhooks` |
| API-key authentication | `Authorization: Bearer hm_...` |

Each patient has their own account (Supabase Auth). Every database query is filtered by the signed-in patient, and API keys only ever return the data of the patient who created them.

## Setup

1. Run the SQL files in the Supabase SQL Editor, in order:
   `supabase/schema.sql` → `supabase/migrations/20261120_lock_down_private_tables.sql` → `20261128_phase2_health_records.sql` → `20261129_multiuser_vitals_email.sql`.
2. In Supabase → Storage create a **private** bucket named `health-reports`.
3. Add the environment variables from `.env.example` in Vercel (Production + Preview), then redeploy.
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` is in Supabase → Project Settings → API.
   - `RESEND_API_KEY` comes from [resend.com](https://resend.com). Without a verified domain, Resend only delivers to the email you registered with — fine for a demo.
   - `CRON_SECRET` can be any long random string. Vercel then sends it to the cron route automatically.
4. Create an account on the login page and fill in your profile.

## Email reminders

* A Vercel Cron job (`vercel.json`) calls `/api/cron/reminders` once a day at 08:00 IST (02:30 UTC). Vercel's free Hobby plan allows one run per day. It emails each patient their appointments for the next 3 days and today's medications.
* An email is also sent immediately when an appointment is booked, changed or cancelled, or a medication is added.
* Patients can switch emails off, or send themselves a test, on the Profile page.

## External API

Create a key in **Settings → API keys** (shown once). Send it as a Bearer token:

```bash
curl -H "Authorization: Bearer hm_xxx" https://YOUR-APP.vercel.app/api/appointments
```

| Method & path | Purpose |
|---|---|
| `GET /api/appointments` · `POST /api/appointments` | list / create |
| `GET / PUT / DELETE /api/appointments/{id}` | read / edit / delete one |
| `GET /api/medications` · `POST /api/medications` | list / create |
| `GET / PUT / DELETE /api/medications/{id}` | read / edit / delete one |
| `GET /api/webhooks` · `POST /api/webhooks` · `DELETE /api/webhooks?id=` | manage webhooks |
| `GET /api/webhooks/deliveries` | last 50 delivery attempts |

## Webhooks

Register `{ "url": "https://example.com/hook", "events": ["*"] }` (HTTPS, public address only). Events: `appointments.created`, `appointments.updated`, `appointments.cancelled`, `appointments.deleted`, `medications.created`, `medications.updated`, `medications.deleted`.

Each delivery is a JSON `POST` `{ event, timestamp, data }` with headers `X-HealthMate-Event`, `X-HealthMate-Timestamp` and `X-HealthMate-Signature: sha256=<hex>`. The signature is `HMAC-SHA256(secret, timestamp + "." + rawBody)`; the `secret` is returned when you create the webhook. Failed deliveries are retried 3 times (1 s, 2 s back-off) and logged.

## Notes

* AI-extracted report values are never saved until the patient reviews and confirms them.
* The assistant gives general information only and never diagnoses.
* Not a medical device. Do not use it for emergencies.
