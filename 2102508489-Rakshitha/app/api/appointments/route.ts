import { type NextRequest } from "next/server";
import { validateApiKey } from "@/lib/auth";
import { getAppointments, createAppointment } from "@/lib/db";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET(request: NextRequest) {
  const userId = await validateApiKey(request);
  if (!userId) return Response.json({ error: "Unauthorized — provide a valid Bearer API key." }, { status: 401, headers: CORS });
  try {
    const appointments = await getAppointments(userId);
    return Response.json({ appointments }, { headers: CORS });
  } catch (err: unknown) {
    return Response.json({ error: (err as Error).message }, { status: 500, headers: CORS });
  }
}

export async function POST(request: NextRequest) {
  const userId = await validateApiKey(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401, headers: CORS });
  try {
    const body = await request.json();
    const { doctor, specialty, date, time, notes, status } = body;
    if (!doctor || !date || !time) {
      return Response.json({ error: "doctor, date and time are required." }, { status: 400, headers: CORS });
    }
    const appointment = await createAppointment(userId, {
      doctor,
      specialty: specialty ?? "General Consultation",
      date,
      time,
      notes: notes ?? null,
      status: status ?? "upcoming",
    });
    return Response.json({ appointment }, { status: 201, headers: CORS });
  } catch (err: unknown) {
    return Response.json({ error: (err as Error).message }, { status: 500, headers: CORS });
  }
}
