#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
API_KEY="${API_KEY:?Set API_KEY=pgk_live_... before running}"

echo "1. POST /api/v1/analyze"
curl -sS -X POST "$BASE_URL/api/v1/analyze" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $API_KEY" \
  -d '{"notes":"Photosynthesis converts light energy into chemical energy in chloroplasts."}' | head -c 200; echo ""

echo "2. POST /api/v1/papers"
PAPER_RES=$(curl -sS -X POST "$BASE_URL/api/v1/papers" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $API_KEY" \
  -d '{"notes":"Photosynthesis converts light energy into chemical energy.","config":{"totalMarks":20,"difficulty":"easy","mcqCount":2,"shortCount":2,"longCount":0}}')
echo "$PAPER_RES" | head -c 200; echo ""
PAPER_ID=$(echo "$PAPER_RES" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.data?.paper?.id||'')")

echo "3. GET /api/v1/papers"
curl -sS "$BASE_URL/api/v1/papers" -H "x-api-key: $API_KEY" | head -c 200; echo ""

if [ -n "$PAPER_ID" ]; then
  echo "4. GET /api/v1/papers/$PAPER_ID"
  curl -sS "$BASE_URL/api/v1/papers/$PAPER_ID" -H "x-api-key: $API_KEY" | head -c 200; echo ""

  echo "5. GET /api/v1/papers/$PAPER_ID/pdf"
  curl -sS -o /tmp/papergen-test.pdf "$BASE_URL/api/v1/papers/$PAPER_ID/pdf?answers=true" -H "x-api-key: $API_KEY"
  ls -lh /tmp/papergen-test.pdf
fi

echo "6. POST /api/v1/webhooks"
WH_RES=$(curl -sS -X POST "$BASE_URL/api/v1/webhooks" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $API_KEY" \
  -d '{"url":"https://httpbin.org/post","events":["paper.generated","paper.deleted"]}')
echo "$WH_RES" | head -c 200; echo ""
WH_ID=$(echo "$WH_RES" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.data?.webhook?.id||'')")

echo "7. GET /api/v1/webhooks"
curl -sS "$BASE_URL/api/v1/webhooks" -H "x-api-key: $API_KEY" | head -c 200; echo ""

echo "8. POST /api/v1/webhooks/test"
curl -sS -X POST "$BASE_URL/api/v1/webhooks/test" -H "x-api-key: $API_KEY" | head -c 200; echo ""

if [ -n "$WH_ID" ]; then
  echo "9. DELETE /api/v1/webhooks?id=$WH_ID"
  curl -sS -X DELETE "$BASE_URL/api/v1/webhooks?id=$WH_ID" -H "x-api-key: $API_KEY"
  echo ""
fi

if [ -n "$PAPER_ID" ]; then
  echo "10. DELETE /api/v1/papers/$PAPER_ID"
  curl -sS -X DELETE "$BASE_URL/api/v1/papers/$PAPER_ID" -H "x-api-key: $API_KEY"
  echo ""
fi

echo "11. GET /api/v1/openapi.json"
curl -sS "$BASE_URL/api/v1/openapi.json" | head -c 150; echo ""
