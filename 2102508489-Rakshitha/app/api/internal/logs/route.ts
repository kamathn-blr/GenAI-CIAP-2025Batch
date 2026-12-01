import { type NextRequest } from "next/server";
import { getLogsForDate } from "@/lib/db";

export async function GET(request: NextRequest) {
  const date = request.nextUrl.searchParams.get("date") ?? new Date().toISOString().split("T")[0];
  const logs = await getLogsForDate(date);
  return Response.json({ logs });
}
