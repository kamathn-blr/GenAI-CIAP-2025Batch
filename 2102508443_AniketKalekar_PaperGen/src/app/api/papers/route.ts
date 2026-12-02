import { NextResponse } from "next/server";
import { safeNextError } from "@/lib/apiError";
import { listPapersService } from "@/lib/paperService";

export async function GET() {
  try {
    const papers = await listPapersService();
    return NextResponse.json({ papers });
  } catch (err) {
    return safeNextError(err, 500, "papers GET");
  }
}
