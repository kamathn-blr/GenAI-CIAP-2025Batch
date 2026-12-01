import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/route-guard";
import { supabaseAdmin } from "@/lib/supabase";
import { getUserEmail } from "@/lib/email";

const FIELDS = "full_name,date_of_birth,gender,height_cm,weight_kg,blood_group,conditions,allergies,current_medications,phone,email_reminders,profile_completed";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { data } = await supabaseAdmin.from("patient_profiles").select(FIELDS).eq("user_id", auth.userId).maybeSingle();
  return NextResponse.json({ profile: data, email: await getUserEmail(auth.userId) }, { headers: { "Cache-Control": "no-store, private" } });
}

const text = (v: unknown, max = 500) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const num = (v: unknown, min: number, max: number) => {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined; // undefined = invalid
};

export async function PUT(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const b = await request.json().catch(() => ({}));

  const height = num(b.height_cm, 30, 260);
  const weight = num(b.weight_kg, 2, 400);
  if (height === undefined) return NextResponse.json({ error: "Height must be between 30 and 260 cm." }, { status: 400 });
  if (weight === undefined) return NextResponse.json({ error: "Weight must be between 2 and 400 kg." }, { status: 400 });
  const fullName = text(b.full_name, 120);
  if (!fullName) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (height === null || weight === null) return NextResponse.json({ error: "Height and weight are required." }, { status: 400 });
  const dob = typeof b.date_of_birth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date_of_birth) ? b.date_of_birth : null;

  const { data: before } = await supabaseAdmin.from("patient_profiles").select("height_cm,weight_kg").eq("user_id", auth.userId).maybeSingle();

  const row = {
    user_id: auth.userId,
    full_name: fullName,
    date_of_birth: dob,
    gender: text(b.gender, 30),
    height_cm: height,
    weight_kg: weight,
    blood_group: text(b.blood_group, 5),
    conditions: text(b.conditions),
    allergies: text(b.allergies),
    current_medications: text(b.current_medications),
    phone: text(b.phone, 30),
    email_reminders: b.email_reminders !== false,
    profile_completed: true,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabaseAdmin.from("patient_profiles").upsert(row, { onConflict: "user_id" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Height/weight changes become data points so the trend shows how they changed.
  const today = new Date().toISOString().slice(0, 10);
  const points = [] as Array<Record<string, unknown>>;
  if (!before || Number(before.weight_kg) !== weight) points.push({ user_id: auth.userId, source: "profile", metric_key: "weight_kg", metric_label: "Weight", value: weight, unit: "kg", measured_at: today, extraction_confidence: "confirmed" });
  if (!before || Number(before.height_cm) !== height) points.push({ user_id: auth.userId, source: "profile", metric_key: "height_cm", metric_label: "Height", value: height, unit: "cm", measured_at: today, extraction_confidence: "confirmed" });
  if (points.length) await supabaseAdmin.from("health_measurements").insert(points);

  return NextResponse.json({ success: true });
}
