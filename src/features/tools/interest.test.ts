import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateInterest } from "./interest";

test("zero rate leaves the entire unpaid balance separate from interest", () => {
  assert.deepEqual(estimateInterest("35000.75", "0", "2026-11-22", "2026-12-22", "compound"), {
    error: null,
    days: 30,
    principal: 35000.75,
    interest: 0,
    total: 35000.75,
  });
});
test("fractional annual rates, dates before the due date and monthly compounding", () => {
  assert.equal(estimateInterest("10000", "12.25", "2025-12-22", "2026-12-22", "simple").interest, 1225);
  assert.equal(estimateInterest("10000", "12", "2026-12-23", "2026-12-22", "compound").interest, 0);
  assert.equal(estimateInterest("10000", "12", "2026-11-22", "2026-12-22", "compound").interest, 98.56);
});
test("missing, negative, impossible and out-of-range inputs do not produce totals", () => {
  for (const [amount, rate, date] of [
    ["", "12", "2026-12-01"],
    ["500", "-3", "2026-12-01"],
    ["35000", "5", "2026-02-30"],
    ["999999999999999", "60", "2026-11-22"],
  ]) {
    assert.ok(estimateInterest(amount, rate, date, "2026-12-22", "simple").error);
  }
});
