import { type NextRequest } from "next/server";
import { validateApiKey } from "@/lib/auth";
import { getMedications, createMedication } from "@/lib/db";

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
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401, headers: CORS });
  try {
    const medications = await getMedications(userId);
    return Response.json({ medications }, { headers: CORS });
  } catch (err: unknown) {
    return Response.json({ error: (err as Error).message }, { status: 500, headers: CORS });
  }
}

export async function POST(request: NextRequest) {
  const userId = await validateApiKey(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401, headers: CORS });
  try {
    const body = await request.json();
    const { name, dosage, frequency, times, start_date, end_date, notes } = body;
    if (!name || !dosage) {
      return Response.json({ error: "name and dosage are required." }, { status: 400, headers: CORS });
    }
    const medication = await createMedication(userId, {
      name,
      dosage,
      frequency: frequency ?? "once_daily",
      times: times ?? ["08:00"],
      start_date: start_date ?? new Date().toISOString().split("T")[0],
      end_date: end_date ?? null,
      notes: notes ?? null,
      active: true,
    });
    return Response.json({ medication }, { status: 201, headers: CORS });
  } catch (err: unknown) {
    return Response.json({ error: (err as Error).message }, { status: 500, headers: CORS });
  }
}
