import { NextResponse } from "next/server";
import { getAdminOverviewServer } from "@/lib/services/admin-service";

export async function GET() {
  const overview = await getAdminOverviewServer();
  if (!overview.authorized) {
    return NextResponse.json(
      { error: overview.reason || "Forbidden", overview },
      { status: 403 }
    );
  }
  return NextResponse.json({ overview });
}
