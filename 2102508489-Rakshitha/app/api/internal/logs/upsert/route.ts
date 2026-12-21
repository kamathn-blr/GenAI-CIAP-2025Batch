import { type NextRequest } from "next/server";
import { upsertLog } from "@/lib/db";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { medication_id, dose_time, log_date, taken } = body;
  const log = await upsertLog(medication_id, dose_time, log_date, taken);
  return Response.json({ log });
}
