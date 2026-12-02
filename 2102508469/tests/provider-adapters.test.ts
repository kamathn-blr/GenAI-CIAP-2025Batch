import assert from "node:assert/strict";
import test from "node:test";
import { AmazonCreatorsProvider } from "@/lib/providers/amazon-provider";
import { EbayBrowseProvider } from "@/lib/providers/ebay-provider";
import { FlipkartAffiliateProvider } from "@/lib/providers/flipkart-provider";
import {
  KeepaProvider,
  decodeKeepaCsvHistory,
  keepaMinutesToIso,
  keepaPriceToINR,
} from "@/lib/providers/keepa-provider";
import { SerpApiProvider } from "@/lib/providers/serpapi-provider";
import { checkRateLimit } from "@/lib/providers/rate-limiter";
import { sanitizeError } from "@/lib/utils";

test("Keepa epoch and INR paise decoder skips -1 out-of-stock entries", () => {
  assert.equal(keepaPriceToINR(-1), null);
  assert.equal(keepaPriceToINR(4299900), 42999);

  const iso = keepaMinutesToIso(7000000);
  assert.ok(iso.endsWith("Z"));

  const points = decodeKeepaCsvHistory([
    7000000, 4499900,
    7001440, -1,
    7002880, 4299900,
  ]);
  assert.equal(points.length, 2);
  assert.equal(points[0].price, 44999);
  assert.equal(points[1].price, 42999);
  assert.equal(points[1].sourceType, "keepa_historical");
  assert.equal(points[1].isDemo, false);
});

test("all provider adapters gracefully return unconfigured without crashing when keys are absent", async () => {
  const prevSerp = process.env.SERPAPI_API_KEY;
  const prevAmz = process.env.AMAZON_CREATORS_CREDENTIAL_ID;
  const prevFk = process.env.FLIPKART_AFFILIATE_ID;
  const prevKeepa = process.env.KEEPA_API_KEY;
  const prevEbay = process.env.EBAY_CLIENT_ID;

  delete process.env.SERPAPI_API_KEY;
  delete process.env.AMAZON_CREATORS_CREDENTIAL_ID;
  delete process.env.FLIPKART_AFFILIATE_ID;
  delete process.env.KEEPA_API_KEY;
  delete process.env.EBAY_CLIENT_ID;

  try {
    const serpRes = await new SerpApiProvider().searchProducts("iphone");
    const amzRes = await new AmazonCreatorsProvider().searchProducts("iphone");
    const fkRes = await new FlipkartAffiliateProvider().searchProducts("iphone");
    const keepaRes = await new KeepaProvider().getPriceHistory({ asin: "B0TEST" });
    const ebayRes = await new EbayBrowseProvider().searchProducts("iphone");

    assert.equal(serpRes.status, "unconfigured");
    assert.equal(amzRes.status, "unconfigured");
    assert.equal(fkRes.status, "unconfigured");
    assert.equal(keepaRes.status, "unconfigured");
    assert.equal(ebayRes.status, "unconfigured");
  } finally {
    if (prevSerp) process.env.SERPAPI_API_KEY = prevSerp;
    if (prevAmz) process.env.AMAZON_CREATORS_CREDENTIAL_ID = prevAmz;
    if (prevFk) process.env.FLIPKART_AFFILIATE_ID = prevFk;
    if (prevKeepa) process.env.KEEPA_API_KEY = prevKeepa;
    if (prevEbay) process.env.EBAY_CLIENT_ID = prevEbay;
  }
});

test("sanitizeError redacts API keys and bearer tokens", () => {
  const sanitized = sanitizeError(
    new Error("Request failed for https://api.example.com?api_key=secret123&token=abc Bearer eyJhbGciOi")
  );
  assert.equal(sanitized.includes("secret123"), false);
  assert.equal(sanitized.includes("eyJhbGciOi"), false);
  assert.ok(sanitized.includes("[REDACTED]"));
});

test("rate limiter blocks calls beyond window limit and reports retryAfterMs", () => {
  const key = `test-rl-${Date.now()}`;
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  const third = checkRateLimit(key, 2, 10_000);
  assert.equal(third.allowed, false);
  assert.ok(third.retryAfterMs > 0);
});

test("SerpApiProvider handles invalid API error payloads and HTTP 401/429 cleanly", async () => {
  const prevKey = process.env.SERPAPI_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.SERPAPI_API_KEY = "invalid-test-key";

  try {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "Invalid API key" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    const res401 = await new SerpApiProvider().searchProducts("iphone");
    assert.equal(res401.ok, false);
    assert.equal(res401.httpStatus, 401);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "Too many requests" }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    const res429 = await new SerpApiProvider().searchProducts("iphone");
    assert.equal(res429.ok, false);
    assert.equal(res429.status, "rate_limited");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey) process.env.SERPAPI_API_KEY = prevKey;
    else delete process.env.SERPAPI_API_KEY;
  }
});
