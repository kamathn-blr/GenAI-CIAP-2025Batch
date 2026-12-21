import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeApiKey } from "@/lib/api-auth";
import { all } from "@/lib/store";
import { createWebhook, isSafeWebhookUrl, webhookEvents } from "@/lib/webhooks";

const schema = z.object({ url: z.string().url().max(2048), events: z.array(z.enum(webhookEvents)).min(1).max(webhookEvents.length) });

export async function GET(req: NextRequest) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  try {
    const hooks = await all<{ id: string; url: string; events: string[]; createdAt: string; active: boolean }>("webhooks");
    return NextResponse.json({ items: hooks.map(({ id, url, events, createdAt, active }) => ({ id, url, events, createdAt, active })) });
  } catch { return NextResponse.json({ error: "Could not read webhooks." }, { status: 503 }); }
}

export async function POST(req: NextRequest) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Provide an HTTPS callback URL and at least one supported event.", details: parsed.error.flatten() }, { status: 400 });
  if (!isSafeWebhookUrl(parsed.data.url)) return NextResponse.json({ error: "Callback URL must be a public HTTPS endpoint on port 443." }, { status: 400 });
  try {
    const hook = await createWebhook({ url: parsed.data.url, events: parsed.data.events.filter((event, index, events) => events.indexOf(event) === index) });
    return NextResponse.json({ webhook: hook, note: "Store the signing secret now; it is returned only at creation." }, { status: 201 });
  } catch { return NextResponse.json({ error: "Could not save webhook." }, { status: 503 }); }
}
