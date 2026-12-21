import { NextRequest, NextResponse } from "next/server";
import { authorizeApiKey } from "@/lib/api-auth";
import { all } from "@/lib/store";

export async function GET(req: NextRequest) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  try {
    const items = (await all<any>("webhook_deliveries")).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100);
    return NextResponse.json({ items });
  } catch { return NextResponse.json({ error: "Could not read webhook deliveries." }, { status: 503 }); }
}
