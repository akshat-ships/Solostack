import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assessSpecialistDemo, reviewedSampleEvidence, sampleEvidence, type DemoBankInput } from "./collectant-specialist-demo";
import { collectantExamples, remainingCash, transitionCollectant } from "./collectant-workflow";

const today = "2026-12-06";
const cases = collectantExamples(today);
const target = cases[1]!;
const bank: DemoBankInput = { scenario: "matching", amountMinor: 10000, claimMinor: 10000, currency: "INR" };

describe("specialist assessment preview adapter", () => {
  it("uses scoped case data without modifying the journal or balance", () => {
    const before = JSON.stringify(target);
    const evidence = reviewedSampleEvidence(target);
    const result = assessSpecialistDemo(target, today, evidence, bank);
    assert.equal(result.reviewer.status, "references_reviewed");
    assert.equal(result.verifier?.status, "match_proposed");
    assert.equal(result.task.owner, "Verifier");
    assert.equal(result.executionAuthorized, false);
    assert.equal(JSON.stringify(target), before);
    assert.equal(remainingCash(target), target.intake.cashDueMinor);
  });
  it("maps each fictional bank scenario to a review outcome instead of a receipt", () => {
    const evidence = reviewedSampleEvidence(target);
    const expected = { claim_only: "no_posted_bank_credit", duplicate: "duplicate_transfer", allocated: "already_allocated", wrong_payer: "conflicting_identity", historical: "historical_credit", ambiguous: "ambiguous_case", reversed: "no_posted_bank_credit" } as const;
    for (const [scenario, reason] of Object.entries(expected)) {
      const result = assessSpecialistDemo(target, today, evidence, { ...bank, scenario: scenario as DemoBankInput["scenario"] });
      assert.equal(result.verifier?.status, "review");
      assert.equal(result.verifier?.status === "review" && result.verifier.reason, reason);
    }
    assert.equal(assessSpecialistDemo(target, today, evidence, { ...bank, scenario: "off" }).verifier, null);
  });
  it("prioritizes evidence conflicts and distinguishes candidate from reviewed facts", () => {
    const evidence = reviewedSampleEvidence(target);
    const conflict = sampleEvidence(target, "objection", "DEMO-REPLY", "payer_reply", "candidate", { kind: "contact_objection" });
    const result = assessSpecialistDemo(target, today, [...evidence, conflict], bank);
    assert.equal(result.reviewer.status, "hold");
    assert.equal(result.task.owner, "Reviewer");
    assert.equal(result.verifier?.status, "match_proposed");
    assert.throws(() => sampleEvidence(target, "future", "DEMO-REPLY", "payer_reply", "candidate", { kind: "contact_objection" }, target.revision + 1));
    assert.throws(() => assessSpecialistDemo(cases[0]!, today, evidence, bank));
  });
  it("assesses agency claims only on appropriate sample paths and never counts funding as cash", () => {
    const agency = cases[2]!;
    assert.equal(reviewedSampleEvidence(target).some((r) => r.fact.kind === "agency_dependency"), false);
    const plan = assessSpecialistDemo(agency, today, reviewedSampleEvidence(agency), { ...bank, scenario: "off" });
    assert.equal(plan.reviewer.upstreamIsCreditorCash, false);
    assert.equal(plan.reviewer.upstreamClaimEvidenceIds.length, 1);
  });
  it("refuses bank allocation preview on fully attested sample balance", () => {
    const paid = transitionCollectant(target, { type: "receipt", expectedRevision: target.revision, reference: "DEMO-RECEIPT", amountMinor: remainingCash(target), currency: target.intake.currency }, today);
    assert.throws(() => assessSpecialistDemo(paid, today, [], bank), /remaining balance/);
    assert.equal(assessSpecialistDemo(paid, today, [], { ...bank, scenario: "off" }).task.kind, "closed");
  });
});
