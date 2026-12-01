import { getAppointments } from "@/lib/db";

export async function GET() {
  const appointments = await getAppointments();
  return Response.json({ appointments });
}
