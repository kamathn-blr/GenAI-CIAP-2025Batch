import { type NextRequest } from "next/server";
import { validateApiKey } from "@/lib/auth";
import { updateAppointment, deleteAppointment, getAppointmentById } from "@/lib/db";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET(request: NextRequest, ctx: RouteContext<"/api/appointments/[id]">) {
  const userId = await validateApiKey(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401, headers: CORS });
  const { id } = await ctx.params;
  const appointment = await getAppointmentById(userId, id);
  if (!appointment) return Response.json({ error: "Not found" }, { status: 404, headers: CORS });
  return Response.json({ appointment }, { headers: CORS });
}

export async function PUT(request: NextRequest, ctx: RouteContext<"/api/appointments/[id]">) {
  const userId = await validateApiKey(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401, headers: CORS });
  const { id } = await ctx.params;
  try {
    const body = await request.json();
    const appointment = await updateAppointment(userId, id, body);
    return Response.json({ appointment }, { headers: CORS });
  } catch (err: unknown) {
    return Response.json({ error: (err as Error).message }, { status: 500, headers: CORS });
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/appointments/[id]">) {
  const userId = await validateApiKey(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401, headers: CORS });
  const { id } = await ctx.params;
  try {
    await deleteAppointment(userId, id);
    return Response.json({ success: true }, { headers: CORS });
  } catch (err: unknown) {
    return Response.json({ error: (err as Error).message }, { status: 500, headers: CORS });
  }
}
