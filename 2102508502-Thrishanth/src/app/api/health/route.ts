import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";

export async function GET() {
  const requestId = randomUUID();
  return NextResponse.json(
    { data: { status: "ok", service: "college-support-portal", timestamp: new Date().toISOString() }, meta: { requestId } },
    { headers: { "X-Request-Id": requestId } },
  );
}
