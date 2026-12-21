#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:?Set BASE_URL, e.g. https://portal.example}"
ADMIN_EMAIL="${ADMIN_EMAIL:?Set ADMIN_EMAIL to a seeded/admin user}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:?Set ADMIN_PASSWORD}"
WEBHOOK_URL="${WEBHOOK_URL:?Set WEBHOOK_URL to a reachable HTTPS receiver}"
command -v jq >/dev/null || { echo "jq is required" >&2; exit 1; }
cookie_file="$(mktemp)"
trap 'rm -f "$cookie_file"' EXIT

curl --fail --silent "$BASE_URL/api/v1/health" | jq -e '.data.status == "ok"' >/dev/null
curl --fail --silent -c "$cookie_file" -H 'Content-Type: application/json' \
  -d "$(jq -n --arg email "$ADMIN_EMAIL" --arg password "$ADMIN_PASSWORD" '{email:$email,password:$password}')" \
  "$BASE_URL/api/auth/login" | jq -e '.data.user.role == "ADMIN"' >/dev/null

key_result="$(curl --fail --silent -b "$cookie_file" -H 'Content-Type: application/json' \
  -d '{"name":"Deployment smoke test","scopes":["chat:write","tickets:write","tickets:read","webhooks:manage","kb:read"]}' \
  "$BASE_URL/api/v1/api-keys")"
API_KEY="$(jq -r '.data.key' <<<"$key_result")"
KEY_ID="$(jq -r '.data.id' <<<"$key_result")"
test "$API_KEY" != "null"

curl --fail --silent -H "Authorization: Bearer $API_KEY" -H 'Content-Type: application/json' \
  -d '{"question":"What are the library hours?"}' "$BASE_URL/api/v1/chat" | jq -e '.data.answer' >/dev/null

curl --fail --silent -H "Authorization: Bearer $API_KEY" -H 'Content-Type: application/json' \
  -d '{"subject":"Deployment smoke ticket","description":"This deployment smoke test checks ticket creation and AI triage."}' \
  "$BASE_URL/api/v1/tickets" | jq -e '.data.id' >/dev/null

hook_result="$(curl --fail --silent -b "$cookie_file" -H 'Content-Type: application/json' \
  -d "$(jq -n --arg url "$WEBHOOK_URL" '{url:$url,events:["ticket.created","webhook.test"]}')" \
  "$BASE_URL/api/v1/webhooks")"
HOOK_ID="$(jq -r '.data.id' <<<"$hook_result")"
curl --fail --silent -H "Authorization: Bearer $API_KEY" -X POST \
  "$BASE_URL/api/v1/webhooks/$HOOK_ID/test" | jq -e '.data.queued' >/dev/null

delivered=false
for attempt in 1 2 3 4 5 6; do
  log="$(curl --fail --silent -H "Authorization: Bearer $API_KEY" "$BASE_URL/api/v1/webhooks/$HOOK_ID/deliveries")"
  if jq -e '.data | any(.status == "DELIVERED")' <<<"$log" >/dev/null; then delivered=true; break; fi
  sleep 10
done
test "$delivered" = true || { echo "No webhook delivery succeeded; inspect delivery logs." >&2; exit 1; }

curl --fail --silent -H "Authorization: Bearer $API_KEY" -X DELETE "$BASE_URL/api/v1/api-keys/$KEY_ID" >/dev/null
echo "Smoke check passed: health, admin login, key creation, grounded chat, ticket, and webhook delivery."
