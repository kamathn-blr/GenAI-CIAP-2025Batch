import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import { getSessionSecret } from "@/lib/env";
import { json } from "@/lib/http";

export async function GET() {
  const token = (await cookies()).get("ciap_session")?.value;
  if (!token) return noStore({ user: null });

  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(getSessionSecret()));
    if (typeof payload.sub !== "string" || typeof payload.name !== "string" || typeof payload.email !== "string" || (payload.role !== "ADMIN" && payload.role !== "STUDENT")) {
      return noStore({ user: null });
    }
    return noStore({ user: { id: payload.sub, name: payload.name, email: payload.email, role: payload.role } });
  } catch {
    return noStore({ user: null });
  }
}

function noStore(data: unknown) {
  const response = json(data);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}
