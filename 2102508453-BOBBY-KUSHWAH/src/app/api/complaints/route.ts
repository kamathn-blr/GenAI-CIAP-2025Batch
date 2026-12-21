import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest, apiErrorResponse } from "@/lib/api-auth";
import { dbListComplaints, dbCreateComplaint } from "@/lib/db-service";
import { ComplaintCategory, ComplaintPriority } from "@/types";
import { dispatchWebhookEvent } from "@/lib/webhooks";
import { CreateComplaintSchema } from "@/lib/validations";

/**
 * GET /api/complaints
 * Retrieves complaints with optional filtering and pagination from PostgreSQL (or fallback store)
 */
export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated) {
    return apiErrorResponse(auth.error || "Unauthorized", auth.statusCode || 401);
  }

  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");
  const status = searchParams.get("status");
  const priority = searchParams.get("priority");
  const building = searchParams.get("building");
  const search = searchParams.get("search");
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "10", 10) || 10));

  const result = await dbListComplaints({
    category,
    status,
    priority,
    building,
    search,
    page,
    limit,
  });

  return NextResponse.json({
    data: result.data,
    source: result.source,
    pagination: {
      total: result.total,
      page,
      limit,
      totalPages: Math.ceil(result.total / limit),
      hasNextPage: (page - 1) * limit + limit < result.total,
    },
  });
}

/**
 * POST /api/complaints
 * Creates a new complaint via external API in Supabase PostgreSQL and dispatches webhook
 */
export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated) {
    return apiErrorResponse(auth.error || "Unauthorized", auth.statusCode || 401);
  }

  const rawBody = await req.json().catch(() => null);
  if (!rawBody) {
    return apiErrorResponse("Invalid JSON payload", 400);
  }

  const parsed = CreateComplaintSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiErrorResponse(
      parsed.error.issues[0]?.message || "Validation error.",
      400,
      parsed.error.flatten().fieldErrors
    );
  }

  const body = parsed.data;

  const validCategories: ComplaintCategory[] = [
    "electrical",
    "plumbing",
    "furniture",
    "cleaning",
    "internet",
    "classroom_equipment",
    "other",
  ];

  const validPriorities: ComplaintPriority[] = ["low", "medium", "high", "critical"];

  const catLower = body.category?.toLowerCase() as ComplaintCategory;
  const category: ComplaintCategory = validCategories.includes(catLower)
    ? catLower
    : "other";

  const prioLower = body.priority?.toLowerCase() as ComplaintPriority;
  const priority: ComplaintPriority = validPriorities.includes(prioLower)
    ? prioLower
    : "medium";

  const newComplaint = await dbCreateComplaint(
    {
      title: body.title,
      description: body.description,
      category,
      priority,
      building: body.building,
      block: body.block,
      floor: body.floor,
      roomNumber: body.roomNumber,
      imageUrls: body.imageUrls,
      studentId: body.studentId,
      studentName: body.studentName,
      studentEmail: body.studentEmail,
      studentPhone: body.studentPhone,
      department: body.department,
    },
    auth.keyInfo?.name || "API External Client"
  );

  // Dispatch Webhook Notification Asynchronously
  dispatchWebhookEvent("complaint.submitted", newComplaint).catch((err) =>
    console.error("Webhook dispatch error:", err)
  );

  return NextResponse.json(
    {
      message: "Complaint registered successfully.",
      data: newComplaint,
    },
    { status: 201 }
  );
}
