import { supabaseAdmin } from "./supabase";
import { emitEvent } from "./events";
import { assertSafeWebhookUrl } from "./webhooks";

// ─── Types ───────────────────────────────────────────────────────────────────

export type Appointment = {
  id: string;
  doctor: string;
  specialty: string;
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:MM"
  notes: string | null;
  status: "upcoming" | "completed" | "cancelled";
  created_at: string;
};

export type Medication = {
  id: string;
  name: string;
  dosage: string;
  frequency: "once_daily" | "twice_daily" | "thrice_daily" | "weekly" | "as_needed";
  times: string[];
  start_date: string;
  end_date: string | null;
  notes: string | null;
  active: boolean;
  created_at: string;
};

export type MedicationLog = {
  id: string;
  medication_id: string;
  dose_time: string;
  log_date: string;
  taken_at: string | null;
};

export type Webhook = {
  id: string;
  url: string;
  events: string[];
  label: string | null;
  secret?: string;
  created_at: string;
};

export type ApiKey = {
  id: string;
  key_prefix: string;
  label: string;
  created_at: string;
  last_used_at: string | null;
};

// Only these columns may be written from request bodies (blocks user_id / id tampering).
const APPT_FIELDS = ["doctor", "specialty", "date", "time", "notes", "status"] as const;
const MED_FIELDS = ["name", "dosage", "frequency", "times", "start_date", "end_date", "notes", "active"] as const;

function pick<T extends object>(obj: unknown, fields: readonly string[]): Partial<T> {
  const out: Record<string, unknown> = {};
  if (obj && typeof obj === "object") {
    for (const f of fields) if (f in (obj as object)) out[f] = (obj as Record<string, unknown>)[f];
  }
  return out as Partial<T>;
}

// ─── Appointments ─────────────────────────────────────────────────────────────

export async function getAppointments(userId: string): Promise<Appointment[]> {
  const { data, error } = await supabaseAdmin
    .from("appointments")
    .select("*")
    .eq("user_id", userId)
    .order("date", { ascending: true })
    .order("time", { ascending: true });
  if (error) throw new Error(error.message);
  return data as Appointment[];
}

export async function getAppointmentById(userId: string, id: string): Promise<Appointment | null> {
  const { data, error } = await supabaseAdmin
    .from("appointments")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .single();
  if (error) return null;
  return data as Appointment;
}

export async function createAppointment(userId: string, payload: unknown): Promise<Appointment> {
  const clean = pick<Appointment>(payload, APPT_FIELDS);
  const { data, error } = await supabaseAdmin
    .from("appointments")
    .insert({ ...clean, user_id: userId })
    .select()
    .single();
  if (error) throw new Error(error.message);
  emitEvent(userId, "appointments.created", data);
  return data as Appointment;
}

export async function updateAppointment(userId: string, id: string, payload: unknown): Promise<Appointment> {
  const clean = pick<Appointment>(payload, APPT_FIELDS);
  const { data, error } = await supabaseAdmin
    .from("appointments")
    .update(clean)
    .eq("id", id)
    .eq("user_id", userId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  emitEvent(userId, clean.status === "cancelled" ? "appointments.cancelled" : "appointments.updated", data);
  return data as Appointment;
}

export async function deleteAppointment(userId: string, id: string): Promise<void> {
  const existing = await getAppointmentById(userId, id);
  const { error } = await supabaseAdmin.from("appointments").delete().eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);
  if (existing) emitEvent(userId, "appointments.deleted", existing);
}

// ─── Medications ──────────────────────────────────────────────────────────────

export async function getMedications(userId: string): Promise<Medication[]> {
  const { data, error } = await supabaseAdmin
    .from("medications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data as Medication[];
}

export async function getMedicationById(userId: string, id: string): Promise<Medication | null> {
  const { data, error } = await supabaseAdmin
    .from("medications")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .single();
  if (error) return null;
  return data as Medication;
}

export async function createMedication(userId: string, payload: unknown): Promise<Medication> {
  const clean = pick<Medication>(payload, MED_FIELDS);
  const { data, error } = await supabaseAdmin
    .from("medications")
    .insert({ ...clean, user_id: userId })
    .select()
    .single();
  if (error) throw new Error(error.message);
  emitEvent(userId, "medications.created", data);
  return data as Medication;
}

export async function updateMedication(userId: string, id: string, payload: unknown): Promise<Medication> {
  const clean = pick<Medication>(payload, MED_FIELDS);
  const { data, error } = await supabaseAdmin
    .from("medications")
    .update(clean)
    .eq("id", id)
    .eq("user_id", userId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  emitEvent(userId, "medications.updated", data);
  return data as Medication;
}

export async function deleteMedication(userId: string, id: string): Promise<void> {
  const existing = await getMedicationById(userId, id);
  const { error } = await supabaseAdmin.from("medications").delete().eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);
  if (existing) emitEvent(userId, "medications.deleted", existing);
}

// ─── Medication Logs ──────────────────────────────────────────────────────────

export async function getLogsForDate(userId: string, date: string): Promise<MedicationLog[]> {
  const { data, error } = await supabaseAdmin
    .from("medication_logs")
    .select("*")
    .eq("log_date", date)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return data as MedicationLog[];
}

export async function upsertLog(
  userId: string,
  medicationId: string,
  doseTime: string,
  logDate: string,
  taken: boolean,
): Promise<MedicationLog> {
  // The medication must belong to this patient.
  const med = await getMedicationById(userId, medicationId);
  if (!med) throw new Error("Medication not found.");
  const payload = {
    medication_id: medicationId,
    user_id: userId,
    dose_time: doseTime,
    log_date: logDate,
    taken_at: taken ? new Date().toISOString() : null,
  };
  const { data, error } = await supabaseAdmin
    .from("medication_logs")
    .upsert(payload, { onConflict: "medication_id,dose_time,log_date" })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as MedicationLog;
}

// ─── Webhooks ─────────────────────────────────────────────────────────────────

export async function getWebhooks(userId: string): Promise<Webhook[]> {
  const { data, error } = await supabaseAdmin
    .from("webhooks")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data as Webhook[];
}

export async function createWebhook(
  userId: string,
  payload: { url: string; events?: string[]; label?: string },
): Promise<Webhook> {
  await assertSafeWebhookUrl(payload.url);
  const events = Array.isArray(payload.events) && payload.events.length ? payload.events : ["*"];
  const { data, error } = await supabaseAdmin
    .from("webhooks")
    .insert({ url: payload.url, events, label: payload.label ?? null, user_id: userId })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Webhook;
}

export async function deleteWebhook(userId: string, id: string): Promise<void> {
  const { error } = await supabaseAdmin.from("webhooks").delete().eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export async function getWebhookDeliveries(userId: string, limit = 50) {
  const { data, error } = await supabaseAdmin
    .from("webhook_deliveries")
    .select("id,webhook_id,event,success,status_code,attempts,error,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data ?? [];
}

// ─── API Keys ─────────────────────────────────────────────────────────────────

export async function getApiKeys(userId: string): Promise<ApiKey[]> {
  const { data, error } = await supabaseAdmin
    .from("api_keys")
    .select("id, key_prefix, label, created_at, last_used_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data as ApiKey[];
}

export async function createApiKey(
  userId: string,
  payload: { key_prefix: string; key_hash: string; label: string },
): Promise<ApiKey> {
  const { data, error } = await supabaseAdmin
    .from("api_keys")
    .insert({ ...payload, user_id: userId })
    .select("id, key_prefix, label, created_at, last_used_at")
    .single();
  if (error) throw new Error(error.message);
  return data as ApiKey;
}

/** Returns the owning user id for a valid key hash, otherwise null. */
export async function validateApiKeyHash(hash: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("api_keys")
    .select("id,user_id")
    .eq("key_hash", hash)
    .single();
  if (error || !data || !data.user_id) return null;
  await supabaseAdmin.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return data.user_id as string;
}

export async function deleteApiKey(userId: string, id: string): Promise<void> {
  const { error } = await supabaseAdmin.from("api_keys").delete().eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);
}
