import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest, apiErrorResponse } from "@/lib/api-auth";
import { dbAssignComplaintStaff } from "@/lib/db-service";
import { dispatchWebhookEvent } from "@/lib/webhooks";
import { AssignStaffSchema } from "@/lib/validations";

/**
 * POST /api/complaints/[id]/assign
 * Assigns maintenance staff to a complaint in Supabase PostgreSQL
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated) {
    return apiErrorResponse(auth.error || "Unauthorized", auth.statusCode || 401);
  }

  const { id } = params;
  const rawBody = await req.json().catch(() => null);
  const parsed = AssignStaffSchema.safeParse(rawBody);

  if (!parsed.success) {
    return apiErrorResponse(
      parsed.error.issues[0]?.message ||
        "Fields 'staffId' and 'staffName' are required for technician assignment.",
      400
    );
  }

  const body = parsed.data;
  const updatedComplaint = await dbAssignComplaintStaff(
    id,
    body,
    auth.keyInfo?.name || "API External Client"
  );

  if (!updatedComplaint) {
    return apiErrorResponse(
      `Complaint with ID or Ticket Number '${id}' was not found.`,
      404
    );
  }

  // Dispatch Webhook Notification
  dispatchWebhookEvent("complaint.assigned", updatedComplaint).catch(console.error);

  return NextResponse.json({
    message: `Complaint ${updatedComplaint.ticketNumber} successfully assigned to ${body.staffName}.`,
    data: updatedComplaint,
  });
}
