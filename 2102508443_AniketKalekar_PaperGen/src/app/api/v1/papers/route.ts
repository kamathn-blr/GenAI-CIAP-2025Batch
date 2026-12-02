import { authenticateApiKey } from "@/lib/apiKeyAuth";
import { safeV1Error } from "@/lib/apiError";
import { apiError, apiSuccess } from "@/lib/apiResponse";
import {
  createAndSavePaperService,
  listPapersService,
  validateNotes,
  validatePaperConfig,
  ValidationError,
} from "@/lib/paperService";

export async function GET(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth.ok) return auth.response;

  try {
    const papers = await listPapersService();
    return apiSuccess({ papers }, 200);
  } catch (err) {
    return safeV1Error(err, 500, "v1/papers GET");
  }
}

export async function POST(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return apiError("Invalid JSON request body.", 400);
    }

    const payload = body as {
      notes?: unknown;
      config?: unknown;
      title?: unknown;
    };
    const notes = validateNotes(payload.notes);
    const config = validatePaperConfig(payload.config);
    const title = typeof payload.title === "string" ? payload.title : undefined;

    const { paper, condensedNotice } = await createAndSavePaperService(notes, config, title);
    return apiSuccess({ paper, condensedNotice }, 201);
  } catch (err) {
    if (err instanceof ValidationError) {
      return apiError(err.message, 400);
    }
    return safeV1Error(err, 500, "v1/papers POST");
  }
}
