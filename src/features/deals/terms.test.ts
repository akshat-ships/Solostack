import { test } from "node:test";
import assert from "node:assert/strict";
import { pricing, proposal, reviewChecks } from "./terms";
import { replay } from "./model";
import { initial } from "../../app/deal-preview/sample";
const d = replay(initial.find((r) => r.id === "summer")!);
const revised = d.draft!.offer;
test("the same fee can introduce ad usage and an upstream payment dependency", () => {
  assert.deepEqual(reviewChecks(d.offer), []);
  assert.deepEqual(
    reviewChecks(revised).map((c) => c.field),
    ["terms", "usage"],
  );
  assert.deepEqual(reviewChecks({ ...d.offer, usage: "Organic only, non-exclusive, no paid ads" }), []);
  assert.equal(
    reviewChecks({
      ...d.offer,
      usage: "Exclusive in perpetuity",
      scope: "Video with unlimited revisions",
      terms: "On approval",
    }).length,
    4,
  );
});
test("a private rights estimate changes the target without leaking into an outward draft", () => {
  const calc = pricing(revised, 25, 100000, 250000, 850000, 500000);
  assert.equal(calc.production.floor, 2750000);
  assert.equal(calc.target, 4100000);
  assert.equal(calc.gap, 600000);
  assert.equal(calc.covered, 19);
  const scoped = proposal(revised, calc, "scope", 8888800);
  assert.match(scoped, /organic/);
  assert.match(scoped, /final payment date/);
  assert.doesNotMatch(scoped, /₹|88888/);
  assert.doesNotMatch(proposal(revised, calc, "fee"), /₹/);
  const counter = proposal(revised, calc, "fee", 4500000);
  assert.match(counter, /₹45,000/);
  assert.doesNotMatch(counter, /41,000|1,000|8,500/);
  assert.throws(() => pricing(revised, 25, 100000, 250000, -1, 0));
});
