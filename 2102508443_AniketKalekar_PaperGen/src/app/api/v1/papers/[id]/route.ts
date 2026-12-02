import { authenticateApiKey } from "@/lib/apiKeyAuth";
import { safeV1Error } from "@/lib/apiError";
import { apiError, apiSuccess } from "@/lib/apiResponse";
import {
  deletePaperByIdService,
  getPaperByIdService,
} from "@/lib/paperService";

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
    return apiSuccess({ paper }, 200);
  } catch (err) {
    return safeV1Error(err, 500, "v1/papers/[id] GET");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateApiKey(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const deleted = await deletePaperByIdService(id);
    if (!deleted) {
      return apiError("Paper not found.", 404);
    }
    return apiSuccess({ deleted: true, id }, 200);
  } catch (err) {
    return safeV1Error(err, 500, "v1/papers/[id] DELETE");
  }
}
