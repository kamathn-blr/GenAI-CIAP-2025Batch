import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

const windows = new Map<string, { count: number; resetAt: number }>();

export function enforceRateLimit(request: Request, bucket: string, limit: number, windowMs = 60_000) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = request.headers.get("x-real-ip") ?? forwarded ?? "unknown";
  const key = `${bucket}:${ip}`; const now = Date.now(); const current = windows.get(key);
  if (!current || current.resetAt <= now) { windows.set(key, { count: 1, resetAt: now + windowMs }); return null; }
  if (current.count >= limit) {
    const retryAfter = Math.max(1, Math.ceil((current.resetAt - now) / 1000)); const requestId = randomUUID();
    return NextResponse.json({ error: { code: "RATE_LIMITED", message: "Too many requests. Try again shortly." } }, { status: 429, headers: { "Retry-After": String(retryAfter), "X-Request-Id": requestId } });
  }
  current.count += 1;
  if (windows.size > 5000) for (const [keyToCheck, value] of windows) if (value.resetAt <= now) windows.delete(keyToCheck);
  return null;
}
