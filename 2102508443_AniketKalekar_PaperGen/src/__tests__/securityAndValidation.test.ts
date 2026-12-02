import { describe, expect, it, vi, beforeEach } from "vitest";
import dns from "dns";
import { assertSafeWebhookUrl, UnsafeWebhookUrlError } from "@/lib/urlSafety";
import { validateDistribution } from "@/lib/marksValidation";

vi.mock("server-only", () => ({}));

describe("Webhook SSRF protection (assertSafeWebhookUrl)", () => {
  it("rejects file:// URLs", async () => {
    await expect(assertSafeWebhookUrl("file:///etc/passwd")).rejects.toThrow(
      UnsafeWebhookUrlError
    );
  });

  it("rejects http://localhost", async () => {
    await expect(assertSafeWebhookUrl("http://localhost/hook")).rejects.toThrow(
      UnsafeWebhookUrlError
    );
  });

  it("rejects http://127.0.0.1", async () => {
    await expect(assertSafeWebhookUrl("http://127.0.0.1/hook")).rejects.toThrow(
      UnsafeWebhookUrlError
    );
  });

  it("rejects http://169.254.169.254 (metadata IP)", async () => {
    await expect(
      assertSafeWebhookUrl("http://169.254.169.254/latest/meta-data/")
    ).rejects.toThrow(UnsafeWebhookUrlError);
  });

  it("rejects http://10.0.0.5 (private IP)", async () => {
    await expect(assertSafeWebhookUrl("http://10.0.0.5/hook")).rejects.toThrow(
      UnsafeWebhookUrlError
    );
  });

  it("accepts https://example.com", async () => {
    const spy = vi
      .spyOn(dns.promises, "lookup")
      .mockResolvedValueOnce([{ address: "93.184.216.34", family: 4 }] as unknown as dns.LookupAddress);
    const parsed = await assertSafeWebhookUrl("https://example.com/webhook");
    expect(parsed.hostname).toBe("example.com");
    expect(parsed.protocol).toBe("https:");
    spy.mockRestore();
  });
});

describe("Marks distribution validation (validateDistribution)", () => {
  it("rejects { marks: 0, count: 30 }", () => {
    const res = validateDistribution([{ marks: 0, count: 30 }], 30);
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it("rejects duplicate marks entries", () => {
    const res = validateDistribution(
      [
        { marks: 5, count: 3 },
        { marks: 5, count: 3 },
      ],
      30
    );
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => /duplicate/i.test(e))).toBe(true);
  });
});

describe("GET webhooks secret exposure", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.ADMIN_PASSCODE = "test-admin-pass";
  });

  it("GET /api/webhooks never contains secret", async () => {
    vi.doMock("@/lib/supabase/server", () => ({
      getSupabaseServerClient: () => ({
        from: (table: string) => {
          if (table === "pg_webhooks") {
            return {
              select: () => ({
                order: async () => ({
                  data: [
                    {
                      id: "wh-1",
                      url: "https://example.com/hook",
                      events: ["paper.generated"],
                      is_active: true,
                      created_at: "2026-01-01T00:00:00Z",
                    },
                  ],
                  error: null,
                }),
              }),
            };
          }
          return {
            select: () => ({
              order: () => ({
                limit: async () => ({ data: [], error: null }),
              }),
            }),
          };
        },
      }),
    }));

    const { GET } = await import("@/app/api/webhooks/route");
    const req = new Request("http://localhost/api/webhooks", {
      headers: { "x-admin-passcode": "test-admin-pass" },
    });
    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(JSON.stringify(json)).not.toContain("secret");
  });
});
