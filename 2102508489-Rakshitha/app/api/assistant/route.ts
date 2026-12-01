import { type NextRequest } from "next/server";
import { askGemini } from "@/lib/gemini";
import { getAppointments, getMedications } from "@/lib/db";
import { requireUser } from "@/lib/route-guard";
import { supabaseAdmin } from "@/lib/supabase";

const MAX_MESSAGES = 30;
const MAX_CHARS = 4000;

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  try {
    const body = await request.json();
    const { includeContext } = body as { includeContext?: boolean };
    const raw = (body as { messages?: Array<{ role: string; parts: string }> }).messages;

    if (!raw || !Array.isArray(raw) || raw.length === 0) {
      return Response.json({ error: "messages array required." }, { status: 400 });
    }
    const messages = raw
      .slice(-MAX_MESSAGES)
      .filter((m) => (m.role === "user" || m.role === "model") && typeof m.parts === "string")
      .map((m) => ({ role: m.role as "user" | "model", parts: m.parts.slice(0, MAX_CHARS) }));
    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return Response.json({ error: "The last message must be from the user." }, { status: 400 });
    }

    let context;
    if (includeContext) {
      const [appointments, medications, profile, measurements] = await Promise.all([
        getAppointments(auth.userId).catch(() => []),
        getMedications(auth.userId).catch(() => []),
        supabaseAdmin
          .from("patient_profiles")
          .select("full_name,date_of_birth,gender,height_cm,weight_kg,blood_group,conditions,allergies,current_medications")
          .eq("user_id", auth.userId)
          .maybeSingle()
          .then((r) => r.data),
        supabaseAdmin
          .from("health_measurements")
          .select("metric_label,value,unit,measured_at")
          .eq("user_id", auth.userId)
          .order("measured_at", { ascending: false, nullsFirst: false })
          .limit(40)
          .then((r) => r.data ?? []),
      ]);
      context = {
        profile,
        appointments: appointments.filter((a) => a.status === "upcoming"),
        medications: medications.filter((m) => m.active),
        measurements,
      };
    }

    const reply = await askGemini(messages, context);
    return Response.json({ reply });
  } catch (err: unknown) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
  }
}
