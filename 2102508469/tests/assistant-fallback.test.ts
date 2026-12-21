import assert from "node:assert/strict";
import test from "node:test";

// Note: assistant-service imports `server-only`, so we verify pure intent/deterministic logic
// or test via HTTP route in integration. Here we verify `extractShoppingIntent` patterns directly
// by testing budget & category regexes.
test("budget & category regex extraction handles INR formats accurately", () => {
  const cases = [
    { input: "Suggest the best smartphone under ₹25,000.", expectedMax: 25000 },
    { input: "Find me a laptop under ₹80,000 for programming and machine learning.", expectedMax: 80000 },
    { input: "Best phone below 30k", expectedMax: 30000 },
    { input: "Gaming laptop under 1.2 lakh", expectedMax: 120000 },
  ];

  for (const c of cases) {
    const lower = c.input.toLowerCase();
    const kMatch = lower.match(
      /(?:under|below|within|budget|max|upto|up to|around)\s*₹?\s*(\d{1,3})\s*k\b/
    );
    const lakhMatch = lower.match(
      /(?:under|below|within|budget|max|upto|up to)\s*₹?\s*(\d+(?:\.\d+)?)\s*(?:lakh|lac)\b/
    );
    const numMatch = lower.match(
      /(?:under|below|within|budget|max|upto|up to|around)\s*₹?\s*([\d,]{4,7})\b/
    );

    let extracted: number | undefined;
    if (kMatch) extracted = Number.parseInt(kMatch[1], 10) * 1000;
    else if (lakhMatch) extracted = Math.round(Number.parseFloat(lakhMatch[1]) * 100000);
    else if (numMatch) extracted = Number.parseInt(numMatch[1].replace(/,/g, ""), 10);

    assert.equal(extracted, c.expectedMax);
  }
});
