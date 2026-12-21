import { describe, expect, it } from "vitest";
import { createApiKey, verifyApiSecret } from "../src/lib/api-auth";
import { verifyWebhookSignature, webhookSignature } from "../src/lib/webhooks";
import { chatRequestSchema, faqQuerySchema, ticketCreateSchema } from "../src/lib/validators";

describe("API key security", () => {
  it("creates a structured key and verifies only the secret hash", () => {
    const result = createApiKey();
    expect(result.key).toMatch(/^ciap_live_[a-f0-9]{8}_[a-f0-9]{64}$/);
    expect(result.prefix).toHaveLength(8);
    expect(verifyApiSecret(result.key.split("_").at(-1)!, result.hash)).toBe(true);
    expect(verifyApiSecret("f".repeat(64), result.hash)).toBe(false);
  });
});

describe("webhook signature", () => {
  it("accepts an authentic signature and rejects tampering", () => {
    const raw = JSON.stringify({ type: "webhook.test" }); const timestamp = "1790000000"; const secret = "sample-webhook-secret";
    const signature = webhookSignature(secret, timestamp, raw);
    expect(verifyWebhookSignature(secret, timestamp, raw, signature)).toBe(true);
    expect(verifyWebhookSignature(secret, timestamp, `${raw} `, signature)).toBe(false);
  });
});

describe("request validators", () => {
  it("accepts bounded chat questions and rejects oversized history", () => {
    expect(chatRequestSchema.safeParse({ question: "What are library hours?" }).success).toBe(true);
    expect(chatRequestSchema.safeParse({ question: "Hi", history: Array.from({ length: 7 }, () => ({ role: "user", text: "x" })) }).success).toBe(false);
  });
  it("validates ticket size and clamps query pagination", () => {
    expect(ticketCreateSchema.safeParse({ subject: "Fee question", description: "Please explain the balance on my account." }).success).toBe(true);
    expect(ticketCreateSchema.safeParse({ subject: "No", description: "short" }).success).toBe(false);
    expect(faqQuerySchema.parse({ page: "2", limit: "15" })).toMatchObject({ page: 2, limit: 15 });
    expect(faqQuerySchema.safeParse({ page: "0", limit: "500" }).success).toBe(false);
  });
});
