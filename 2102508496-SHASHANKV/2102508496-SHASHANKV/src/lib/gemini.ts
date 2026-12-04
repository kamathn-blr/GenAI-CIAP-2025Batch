import {
  explainCodeUnified,
  listModelsUnified,
  InputValidationError,
  buildSystemPrompt,
  parseStructuredJson,
  normalizeExplanation,
} from "./ai-provider";
import type { CodeExplanation, ExplainRequest } from "./types";

export {
  InputValidationError,
  buildSystemPrompt,
  parseStructuredJson,
  normalizeExplanation,
};

/**
 * Backwards-compatible wrapper delegating to explainCodeUnified.
 */
export async function explainCode(
  request: ExplainRequest
): Promise<CodeExplanation> {
  return explainCodeUnified(request);
}

/**
 * Backwards-compatible wrapper delegating to listModelsUnified.
 */
export async function listModels(
  apiKey?: string,
  baseUrl?: string
): Promise<{ id: string; displayName: string; description?: string }[]> {
  const result = await listModelsUnified(apiKey, baseUrl);
  return result.models;
}
