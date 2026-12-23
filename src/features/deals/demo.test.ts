import { test } from "node:test";
import assert from "node:assert/strict";
import { demoSteps } from "./demo";
test("the public demo keeps a promise out of cash until the second credit is recorded", () => {
  const steps = demoSteps();
  assert.deepEqual(
    steps.map((s) => s.open),
    ["₹35,000", "₹15,000", "₹15,000", "₹15,000", "₹0"],
  );
  assert.deepEqual(
    steps.map((s) => s.received),
    ["₹0", "₹20,000", "₹20,000", "₹20,000", "₹35,000"],
  );
});
