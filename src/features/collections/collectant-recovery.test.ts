import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { planRecovery, defaultScenario, type RecoveryScenario } from "./collectant-recovery";
import { assessSpecialistDemo, reviewedSampleEvidence, sampleEvidence } from "./collectant-specialist-demo";
import { collectantExamples, remainingCash, transitionCollectant, type CollectantCase } from "./collectant-workflow";

const day = "2026-12-17";
const silent = collectantExamples(day)[1]!;
const refused = transitionCollectant(silent, { type: "refusal", amountMinor: remainingCash(silent), reference: "DEMO-NO", expectedRevision: 1 }, day);
const options = { feeMinor: 250000, offerMinor: 600000 };
function plan(c: CollectantCase, inputs: Partial<RecoveryScenario> = {}, evidence = reviewedSampleEvidence(c), bank = false) {
  const assessment = assessSpecialistDemo(c, day, evidence, { scenario: bank ? "matching" : "off", currency: "INR", amountMinor: 100, claimMinor: null });
  return planRecovery(c, day, assessment.reviewer, !!assessment.verifier, { ...defaultScenario, ...inputs })!;
}

describe("Read-only recovery choices", () => {
  it("compares the ₹10,000 remainder against ₹6,000 without treating the offer as cash", () => {
    const c = transitionCollectant(silent, { type: "receipt", expectedRevision: 1, reference: "receipt", currency: "INR", amountMinor: remainingCash(silent) - 1000000 }, day);
    const before = JSON.stringify(c);
    const result = plan(c, options);
    assert.equal(result.route, "compare");
    assert.deepEqual(result.economics, { balance: 1000000, ...options, fullRecoveryNet: 750000, noRecoveryNet: -250000, incrementalNet: 150000 });
    assert.equal(result.executionAuthorized, false);
    assert.equal(JSON.stringify(c), before);
    assert.equal(plan(c, { ...options, feeMinor: 400000 }).route, "alternative");
    assert.equal(plan(c, { offerMinor: 1000000 }).route, "terms");
    assert.throws(() => plan(c, { offerMinor: 1000001 }));
  });
  it("distinguishes unknown fees, free work and invalid amounts", () => {
    assert.equal(plan(refused).route, "quote");
    assert.equal(plan(refused).economics?.fullRecoveryNet, null);
    assert.equal(plan(refused, { feeMinor: 0 }).economics?.fullRecoveryNet, remainingCash(refused));
    for (const feeMinor of [-1, 0.5, Infinity, NaN]) assert.throws(() => plan(refused, { feeMinor }));
  });
  it("uses observed history and seller priorities without granting permission", () => {
    assert.equal(plan(refused, { priority: "relationship" }).route, "commercial");
    assert.equal(plan(refused, { history: "resolved_before" }).route, "commercial");
    assert.equal(plan(refused, { history: "resolved_before", priority: "net_cash" }).route, "quote");
    assert.equal(plan(refused, { history: "missed_dates", priority: "relationship" }).route, "quote");
    assert.equal(plan(silent, { priority: "relationship" }).route, "authority");
    assert.equal(plan({ ...refused, policy: { ...refused.policy, attempts: 3 } }, { priority: "relationship" }).route, "quote");
  });
  it("blocks comparison on conflicting evidence, payment checks and restrictions", () => {
    const objection = sampleEvidence(refused, "obj", "reply", "payer_reply", "candidate", { kind: "contact_objection" });
    assert.equal(plan(refused, options, []).route, "evidence");
    assert.equal(plan(refused, options, [objection]).route, "private");
    assert.equal(plan(refused, options, undefined, true).route, "verify");
    for (const [state, route] of [
      [{ ...refused, contact: "objected" }, "private"],
      [{ ...refused, pendingClaim: "claim" }, "verify"],
      [{ ...refused, policy: { ...refused.policy, disputed: true } }, "dispute"],
      [{ ...refused, policy: { ...refused.policy, paused: true } }, "pause"],
      [{ ...refused, referral: { status: "pending", reviewOn: day, owner: "A" } }, "referral"],
      [{ ...refused, closed: "withdrawn" }, "closed"],
      [{ ...refused, refusal: { ...refused.refusal!, amountMinor: 1 } }, "allocation"],
    ] as const) {
      const decision = plan(state, options);
      assert.equal(decision.route, route);
      assert.equal(decision.economics, null);
    }
  });
  it("respects a live promise and rejects stale assessments", () => {
    const c = transitionCollectant(silent, { type: "promise", amountMinor: 100, date: day, expectedRevision: 1, reference: "DEMO" }, day);
    assert.equal(plan(c).route, "wait");
    assert.equal(plan(c).reviewOn, "2026-12-18");
    const assessment = assessSpecialistDemo(silent, day, [], { scenario: "off", currency: "INR", amountMinor: 1, claimMinor: null });
    assert.throws(() => planRecovery(c, day, assessment.reviewer, false));
    assert.equal(plan(collectantExamples(day)[0]!), null);
  });
});

it("uses prior elapsed dates even when a simulated successful resolution is selected", () => {
  const c = { ...refused, elapsedPromiseDates: ["2026-12-06", "2026-12-12"] };
  const result = plan(c, { priority: "relationship", history: "resolved_before" });
  assert.equal(result.route, "quote");
  assert.match(result.why, /2026-12-06 and 2026-12-12/);
  assert.equal(plan({ ...c, pendingClaim: "trace" }).route, "verify");
  assert.equal(plan({ ...c, elapsedPromiseDates: ["2026-12-06"] }, { priority: "relationship" }).route, "commercial");
});
