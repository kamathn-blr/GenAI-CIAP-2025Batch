import { cookies } from "next/headers";
import { NextResponse } from "next/server";
export async function POST(request: Request) {
  (await cookies()).delete("ciap_session");
  if (request.headers.get("accept")?.includes("application/json")) {
    return NextResponse.json({ data: { loggedOut: true } }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  }
  return NextResponse.redirect(new URL("/", request.url), 303);
}
