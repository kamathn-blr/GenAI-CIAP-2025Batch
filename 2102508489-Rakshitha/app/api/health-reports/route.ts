import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/route-guard";
import { supabaseAdmin } from "@/lib/supabase";

const BUCKET = "health-reports";
const MAX_BYTES = 12 * 1024 * 1024;
const allowed = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);
const COLS = "id,original_name,mime_type,file_size,report_date,report_type,lab_name,created_at";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { data, error } = await supabaseAdmin
    .from("health_reports")
    .select(COLS)
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ reports: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose a report file." }, { status: 400 });
    if (!allowed.has(file.type)) return NextResponse.json({ error: "Upload PDF, PNG, JPG, or WEBP files only." }, { status: 415 });
    if (!file.size || file.size > MAX_BYTES) return NextResponse.json({ error: "File must be smaller than 12 MB." }, { status: 413 });

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "report";
    const path = `${auth.userId}/${crypto.randomUUID()}/${safeName}`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { error: uploadError } = await supabaseAdmin.storage.from(BUCKET).upload(path, bytes, { contentType: file.type, upsert: false });
    if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

    const str = (k: string) => {
      const v = form.get(k);
      return typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null;
    };
    const { data: report, error: insertError } = await supabaseAdmin
      .from("health_reports")
      .insert({
        user_id: auth.userId,
        file_path: path,
        original_name: file.name.slice(0, 200),
        mime_type: file.type,
        file_size: file.size,
        report_date: str("report_date"),
        report_type: str("report_type"),
        lab_name: str("lab_name"),
        notes: str("notes"),
      })
      .select(COLS)
      .single();
    if (insertError) {
      await supabaseAdmin.storage.from(BUCKET).remove([path]);
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }
    return NextResponse.json({ report }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload failed." }, { status: 500 });
  }
}

/** Save the measurements the patient reviewed/confirmed. Body: { id, report_date?, measurements: [...] } */
export async function PATCH(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  try {
    const body = (await request.json()) as {
      id?: string;
      report_date?: string | null;
      measurements?: Array<{ metric_key: string; metric_label: string; value: number; unit: string; measured_at?: string | null; reference_range?: string | null; corrected?: boolean }>;
    };
    const { id, measurements } = body;
    if (!id || !Array.isArray(measurements) || measurements.length > 100) return NextResponse.json({ error: "Invalid measurements payload." }, { status: 400 });

    const { data: report } = await supabaseAdmin.from("health_reports").select("id,report_date").eq("id", id).eq("user_id", auth.userId).maybeSingle();
    if (!report) return NextResponse.json({ error: "Report not found." }, { status: 404 });

    const fallbackDate = body.report_date || report.report_date || new Date().toISOString().slice(0, 10);
    const dateOk = (d?: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);

    const clean = measurements
      .filter((m) => m && /^[a-z0-9_]{1,80}$/.test(m.metric_key) && typeof m.metric_label === "string" && String(m.value ?? "").trim() !== "" && Number.isFinite(Number(m.value)) && typeof m.unit === "string")
      .map((m) => ({
        user_id: auth.userId,
        report_id: id,
        source: "report",
        metric_key: m.metric_key,
        metric_label: m.metric_label.slice(0, 120),
        value: Number(m.value),
        unit: m.unit.slice(0, 30),
        measured_at: dateOk(m.measured_at) ?? dateOk(fallbackDate),
        reference_range: m.reference_range ? String(m.reference_range).slice(0, 60) : null,
        extraction_confidence: m.corrected ? "corrected" : "confirmed",
      }));
    if (!clean.length) return NextResponse.json({ error: "No valid measurements to save." }, { status: 400 });

    // Saving again replaces the previous save for this report (no duplicates).
    await supabaseAdmin.from("health_measurements").delete().eq("report_id", id).eq("user_id", auth.userId);
    const { data, error } = await supabaseAdmin.from("health_measurements").insert(clean).select();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ measurements: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
}

/** Delete a report, its file and the measurements taken from it. */
export async function DELETE(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const { data: report } = await supabaseAdmin.from("health_reports").select("file_path").eq("id", id).eq("user_id", auth.userId).maybeSingle();
  if (!report) return NextResponse.json({ error: "Report not found." }, { status: 404 });
  await supabaseAdmin.storage.from(BUCKET).remove([report.file_path]);
  await supabaseAdmin.from("health_reports").delete().eq("id", id).eq("user_id", auth.userId);
  return NextResponse.json({ success: true });
}
