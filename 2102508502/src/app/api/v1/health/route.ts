import { json } from "@/lib/http";
export async function GET() { return json({ status: "ok", service: "college-support-portal", timestamp: new Date().toISOString() }); }
