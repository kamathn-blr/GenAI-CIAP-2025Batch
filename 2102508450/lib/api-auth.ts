import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const requests = new Map<string, { count: number; resetAt: number }>();

/** Require the server-side API_KEY using Authorization: Bearer <key> or X-API-Key. */
export function authorizeApiKey(req: NextRequest): NextResponse | null {
  const expected = process.env.API_KEY;
  if (!expected) return NextResponse.json({ error: "API authentication is not configured." }, { status: 503 });
  const authorization = req.headers.get("authorization") || "";
  const supplied = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : req.headers.get("x-api-key") || "";
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return NextResponse.json({ error: "A valid API key is required." }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  const now = Date.now();
  // This project has one configured API key, so keep one shared bucket. Do not
  // trust caller-supplied forwarding headers as rate-limit identities.
  const identity = "configured-api-key";
  const bucket = requests.get(identity);
  if (!bucket || bucket.resetAt <= now) requests.set(identity, { count: 1, resetAt: now + 60_000 });
  else if (bucket.count >= 120) return NextResponse.json({ error: "Rate limit exceeded. Try again in a minute." }, { status: 429, headers: { "Retry-After": String(Math.ceil((bucket.resetAt - now) / 1000)) } });
  else bucket.count++;
  return null;
}
