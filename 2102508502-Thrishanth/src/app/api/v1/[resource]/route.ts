import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { error, json } from "@/lib/http";

const config = {
  departments: { scope: "kb:read", model: () => prisma.department.findMany({ include: { programs: true }, orderBy: { name: "asc" } }) },
  programs: { scope: "kb:read", model: () => prisma.program.findMany({ include: { department: true }, orderBy: { name: "asc" } }) },
  calendar: { scope: "kb:read", model: () => prisma.calendarEvent.findMany({ orderBy: { startsAt: "asc" } }) },
  contacts: { scope: "kb:read", model: () => prisma.contact.findMany({ orderBy: { office: "asc" } }) },
} as const;
export async function GET(request: Request, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  if (!(resource in config)) return error("NOT_FOUND", "Resource not found.", 404);
  const key = resource as keyof typeof config; const auth = await requireApi(request, config[key].scope);
  if (auth.response) return auth.response;
  return json(await config[key].model());
}
