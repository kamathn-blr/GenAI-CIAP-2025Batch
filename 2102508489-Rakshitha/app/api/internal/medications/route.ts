import { getMedications } from "@/lib/db";

export async function GET() {
  const medications = await getMedications();
  return Response.json({ medications });
}
