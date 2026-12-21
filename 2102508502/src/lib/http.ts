import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

export function json(data: unknown, status = 200, meta: Record<string, unknown> = {}) {
  const requestId = randomUUID();
  return NextResponse.json({ data, meta: { requestId, ...meta } }, { status, headers: { "X-Request-Id": requestId, "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type, X-API-Key", "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS" } });
}

export function error(code: string, message: string, status: number, details?: unknown) {
  const requestId = randomUUID();
  return NextResponse.json({ error: { code, message, ...(details ? { details } : {}) } }, { status, headers: { "X-Request-Id": requestId, "Access-Control-Allow-Origin": "*" } });
}

export function parsePage(url: URL) {
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 20)));
  return { page, limit, skip: (page - 1) * limit };
}
