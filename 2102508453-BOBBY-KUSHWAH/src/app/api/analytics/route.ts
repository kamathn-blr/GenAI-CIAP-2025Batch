import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest, apiErrorResponse } from "@/lib/api-auth";
import { dbGetAnalytics } from "@/lib/db-service";

/**
 * GET /api/analytics
 * Retrieves comprehensive facility complaints metrics and resolution SLAs
 */
export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated) {
    return apiErrorResponse(auth.error || "Unauthorized", auth.statusCode || 401);
  }

  const analytics = await dbGetAnalytics();
  return NextResponse.json(analytics);
}
