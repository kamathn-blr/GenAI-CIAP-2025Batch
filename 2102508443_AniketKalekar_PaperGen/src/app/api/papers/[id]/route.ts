import { NextResponse } from "next/server";
import { safeNextError } from "@/lib/apiError";
import { getPaperByIdService } from "@/lib/paperService";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const paper = await getPaperByIdService(id);
    if (!paper) {
      return NextResponse.json({ error: "Paper not found." }, { status: 404 });
    }
    return NextResponse.json({ paper });
  } catch (err) {
    return safeNextError(err, 500, "papers/[id] GET");
  }
}
