import { NextRequest, NextResponse } from "next/server";
import { getApiComplaints, updateApiComplaints } from "@/lib/api-store";
import { dbGetComplaintById } from "@/lib/db-service";
import { verifyAuthenticatedSession } from "@/lib/auth-guard";
import { dispatchWebhookEvent, WebhookEventType } from "@/lib/webhooks";
import { Complaint } from "@/types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/internal/sync
 * Dispatches real webhooks for authenticated UI complaint mutations stored in Supabase.
 */
export async function POST(req: NextRequest) {
  try {
    const sessionUser = await verifyAuthenticatedSession();
    if (!sessionUser) {
      return NextResponse.json(
        { error: "Unauthorized: Valid CampusFix session required." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { action, complaint } = body as {
      action: "create" | "assign" | "status_update" | "priority_update";
      complaint?: Complaint;
    };

    if (!complaint) {
      return NextResponse.json({ error: "Missing complaint payload" }, { status: 400 });
    }

    if ((action === "assign" || action === "priority_update") && sessionUser.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden: Only Administrators can assign staff or override priority." },
        { status: 403 }
      );
    }

    if (
      action === "status_update" &&
      sessionUser.role !== "admin" &&
      sessionUser.role !== "staff"
    ) {
      return NextResponse.json(
        { error: "Forbidden: Only Staff or Admin can update complaint status." },
        { status: 403 }
      );
    }

    const syncedComplaint =
      (UUID_REGEX.test(complaint.id) ? await dbGetComplaintById(complaint.id) : null) ||
      complaint;

    const currentStore = getApiComplaints();
    const existsIdx = currentStore.findIndex((c) => c.id === syncedComplaint.id);
    if (existsIdx >= 0) {
      currentStore[existsIdx] = syncedComplaint;
      updateApiComplaints([...currentStore]);
    } else {
      updateApiComplaints([syncedComplaint, ...currentStore]);
    }

    // Dispatch corresponding lifecycle webhook(s)
    const eventsToFire: WebhookEventType[] = [];
    if (action === "create") {
      eventsToFire.push("complaint.submitted");
    } else if (action === "assign") {
      eventsToFire.push("complaint.assigned");
    } else if (action === "status_update") {
      eventsToFire.push("complaint.status_updated");
      if (syncedComplaint.status === "resolved") {
        eventsToFire.push("complaint.resolved");
      }
    }

    const logs = [];
    for (const ev of eventsToFire) {
      const dispatched = await dispatchWebhookEvent(ev, syncedComplaint);
      logs.push(...dispatched);
    }

    return NextResponse.json({
      synced: true,
      ticketNumber: syncedComplaint.ticketNumber,
      webhooksDispatched: logs.length,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Internal sync error" },
      { status: 500 }
    );
  }
}

