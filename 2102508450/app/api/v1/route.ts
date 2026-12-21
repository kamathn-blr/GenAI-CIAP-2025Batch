import { NextRequest, NextResponse } from "next/server";
import { authorizeApiKey } from "@/lib/api-auth";
import { webhookEvents } from "@/lib/webhooks";

export async function GET(req: NextRequest) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  return NextResponse.json({
    name: "Important Information Notifier API",
    version: "1.0",
    documentation: "https://github.com/pavaman36/gen-ai-2/blob/main/docs/API.md",
    endpoints: ["/api/v1/commands", "/api/v1/reminders", "/api/v1/notes", "/api/v1/webhooks", "/api/v1/webhook-deliveries"],
    webhookEvents,
  });
}
