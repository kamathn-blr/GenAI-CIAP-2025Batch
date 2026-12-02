import { authenticateApiKey } from "@/lib/apiKeyAuth";
import { safeV1Error } from "@/lib/apiError";
import { apiError, apiSuccess } from "@/lib/apiResponse";
import {
  analyzeNotesService,
  validateNotes,
  ValidationError,
} from "@/lib/paperService";

export async function POST(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return apiError("Invalid JSON request body.", 400);
    }

    const notes = validateNotes((body as { notes?: unknown }).notes);
    const topics = await analyzeNotesService(notes);
    return apiSuccess({ topics }, 200);
  } catch (err) {
    if (err instanceof ValidationError) {
      return apiError(err.message, 400);
    }
    return safeV1Error(err, 500, "v1/analyze POST");
  }
}
