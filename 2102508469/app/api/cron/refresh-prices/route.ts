import { NextRequest, NextResponse } from "next/server";
import { evaluateActivePriceAlerts } from "@/lib/services/alert-service";
import { sanitizeError } from "@/lib/utils";

function isAuthorizedCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const authHeader = request.headers.get("authorization");
  return authHeader === `Bearer ${secret}`;
}

async function handleCron(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured on the server." },
      { status: 503 }
    );
  }

  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await evaluateActivePriceAlerts({ refreshLive: true });
    return NextResponse.json({
      ok: true,
      executedAt: new Date().toISOString(),
      summary,
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}

// Vercel Cron triggers scheduled routes via GET
export async function GET(request: NextRequest) {
  return handleCron(request);
}
