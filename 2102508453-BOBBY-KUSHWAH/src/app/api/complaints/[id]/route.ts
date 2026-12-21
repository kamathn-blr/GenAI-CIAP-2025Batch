import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest, apiErrorResponse } from "@/lib/api-auth";
import { dbGetComplaintById } from "@/lib/db-service";

/**
 * GET /api/complaints/[id]
 * Retrieves a single complaint by UUID or ticketNumber from Supabase PostgreSQL
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated) {
    return apiErrorResponse(auth.error || "Unauthorized", auth.statusCode || 401);
  }

  const { id } = params;
  const complaint = await dbGetComplaintById(id);

  if (!complaint) {
    return apiErrorResponse(
      `Complaint with ID or Ticket Number '${id}' was not found.`,
      404
    );
  }

  return NextResponse.json({
    data: complaint,
  });
}
