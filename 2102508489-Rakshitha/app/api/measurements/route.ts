import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/route-guard";
import { supabaseAdmin } from "@/lib/supabase";
import { METRICS } from "@/lib/metrics";

const COLS = "id,metric_key,metric_label,value,unit,measured_at,reference_range,source,report_id,created_at";

/** Every saved measurement for the signed-in patient (reports + manual vitals), oldest first. */
export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { data, error } = await supabaseAdmin
    .from("health_measurements")
    .select(COLS)
    .eq("user_id", auth.userId)
    .order("measured_at", { ascending: true, nullsFirst: true })
    .order("created_at", { ascending: true })
    .limit(2000);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ measurements: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

/** Add manual vitals. Body: { items: [{ metric_key, value, unit?, measured_at? }] } */
export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  try {
    const { items } = (await request.json()) as { items?: Array<{ metric_key: string; metric_label?: string; value: number; unit?: string; measured_at?: string }> };
    if (!Array.isArray(items) || !items.length || items.length > 20) return NextResponse.json({ error: "Provide 1–20 readings." }, { status: 400 });
    const today = new Date().toISOString().slice(0, 10);
    const rows: Array<{ user_id: string; source: string; metric_key: string; metric_label: string; value: number; unit: string; measured_at: string; extraction_confidence: string }> = [];
    for (const it of items) {
      const meta = METRICS[it.metric_key];
      const value = Number(it.value);
      if (!meta || !Number.isFinite(value) || value <= 0 || value > 100000) {
        return NextResponse.json({ error: `Invalid reading for ${it.metric_key}.` }, { status: 400 });
      }
      rows.push({
        user_id: auth.userId,
        source: "manual",
        metric_key: it.metric_key,
        metric_label: meta.label,
        value,
        unit: meta.unit,
        measured_at: it.measured_at && /^\d{4}-\d{2}-\d{2}$/.test(it.measured_at) ? it.measured_at : today,
        extraction_confidence: "confirmed",
      });
    }
    const { data, error } = await supabaseAdmin.from("health_measurements").insert(rows).select(COLS);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Keep the profile's current height/weight in step with the newest reading.
    const latest = (k: string) => rows.filter((r) => r.metric_key === k).sort((a, b) => b.measured_at.localeCompare(a.measured_at))[0];
    const patch: Record<string, number> = {};
    if (latest("weight_kg")) patch.weight_kg = latest("weight_kg").value;
    if (latest("height_cm")) patch.height_cm = latest("height_cm").value;
    if (Object.keys(patch).length) await supabaseAdmin.from("patient_profiles").update({ ...patch, updated_at: new Date().toISOString() }).eq("user_id", auth.userId);

    return NextResponse.json({ measurements: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const { error } = await supabaseAdmin.from("health_measurements").delete().eq("id", id).eq("user_id", auth.userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
