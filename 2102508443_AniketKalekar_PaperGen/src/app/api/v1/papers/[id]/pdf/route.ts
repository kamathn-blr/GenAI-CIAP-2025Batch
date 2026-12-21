import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/lib/apiKeyAuth";
import { apiError } from "@/lib/apiResponse";
import { getPaperByIdService } from "@/lib/paperService";
import { buildPaperPdfDocument } from "@/lib/pdf";
import type { PaperData } from "@/components/PaperPreview";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateApiKey(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const paper = await getPaperByIdService(id);
    if (!paper) {
      return apiError("Paper not found.", 404);
    }

    const url = new URL(request.url);
    const includeAnswerKey = url.searchParams.get("answers") === "true";

    const { doc, filename } = buildPaperPdfDocument(paper as PaperData, {
      includeAnswerKey,
    });
    const pdfBuffer = doc.output("arraybuffer");

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate PDF.";
    return apiError(message, 500);
  }
}
