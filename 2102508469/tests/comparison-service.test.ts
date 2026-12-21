import assert from "node:assert/strict";
import test from "node:test";
import { compareProducts } from "@/lib/services/comparison-service";
import {
  TEST_LAPTOP_MBA,
  TEST_SMARTPHONE_IPHONE,
  TEST_SMARTPHONE_ONEPLUS,
} from "./fixtures";

test("compares two smartphones using smartphone spec template and finds winners", () => {
  const res = compareProducts([TEST_SMARTPHONE_ONEPLUS, TEST_SMARTPHONE_IPHONE]);
  assert.equal(res.category, "smartphones");
  assert.equal(res.bestPriceIndex, 0); // OnePlus 13R at 42,999 < iPhone 16 at 69,900
  assert.equal(res.bestRatingIndex, 1); // iPhone 16 4.7 > 4.5
  assert.ok(res.rows.some((r) => r.key === "RAM" && r.winnerIndex === 0));
  assert.ok(res.rows.some((r) => r.key === "Battery" && r.winnerIndex === 0));
  assert.equal(res.warnings.length, 0);
});

test("omits category-specific rows and emits warning when comparing phone with laptop", () => {
  const res = compareProducts([TEST_SMARTPHONE_ONEPLUS, TEST_LAPTOP_MBA]);
  assert.equal(res.category, "general");
  assert.equal(res.warnings.length, 1);
  assert.match(res.warnings[0], /different categories/i);
  assert.equal(
    res.rows.some((r) => r.key === "Camera" || r.key === "GPU"),
    false
  );
});
