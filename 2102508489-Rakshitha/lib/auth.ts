import { createHash } from "crypto";
import { validateApiKeyHash } from "./db";

/**
 * Hash an API key string using SHA-256.
 * We never store raw keys — only hashes.
 */
export function hashKey(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

/**
 * Validate the Authorization header of an external API request.
 * Returns the id of the patient who owns the key, or null if the key is
 * missing/invalid. External apps only ever see that patient's data.
 */
export async function validateApiKey(request: Request): Promise<string | null> {
  const authHeader = request.headers.get("Authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/);
  if (!match) return null;
  const raw = match[1].trim();
  if (!raw.startsWith("hm_")) return null;
  return validateApiKeyHash(hashKey(raw));
}
