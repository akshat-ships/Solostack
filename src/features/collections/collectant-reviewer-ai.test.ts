import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canAccessReviewerAi, extractReviewerSample, reviewerSampleCandidates, REVIEWER_AI_SAMPLES } from "./collectant-reviewer-ai";
import { collectantExamples, remainingCash } from "./collectant-workflow";
import { reviewerEvidenceSchema } from "./collectant-reviewer";
import { assessSpecialistDemo, reviewedSampleEvidence } from "./collectant-specialist-demo";
import type { ExtractionMessage } from "./evidence-extraction";

const today = "2026-12-06";
const state = collectantExamples(today)[1]!;
const modelOutput = (kind: "payment_claim" | "promise_candidate", quote: string, amountText: string | null, dateText: string | null) => ({ status: "candidates", candidates: [{ kind, sourceId: "reply", quote, amountText, dateText }] });
const sampleText = (id: string) => REVIEWER_AI_SAMPLES.find((s) => s.id === id)!.text;
const access = { orgId: "org-a", role: "owner", pilotAllowlist: "org-a", previewAllowlist: "org-a", configuredModel: "approved", approvedModel: "approved", providerConfigured: true, rateLimitConfigured: true };

describe("Reviewer AI sample boundary", () => {
  it("requires both allowlists, approved exact model, provider and rate-limit configuration", () => {
    assert.equal(canAccessReviewerAi(access), true);
    for (const patch of [{ role: "viewer" }, { pilotAllowlist: undefined }, { previewAllowlist: undefined }, { approvedModel: "different" }, { providerConfigured: false }, { rateLimitConfigured: false }, { orgId: "org-b" }]) assert.equal(canAccessReviewerAi({ ...access, ...patch }), false);
  });
  it("sends only the predefined fictional sample and refuses unapproved text or missing consent", async () => {
    let calls = 0; let sent: ExtractionMessage[] = [];
    const extractor = async (messages: ExtractionMessage[]) => { calls++; sent = messages; return modelOutput("payment_claim", sampleText("reported-transfer"), "INR 12,500", "yesterday"); };
    assert.equal((await extractReviewerSample("reported-transfer", false, extractor)).ok, false);
    assert.equal((await extractReviewerSample("custom personal information", true, extractor)).ok, false);
    assert.equal(calls, 0);
    const result = await extractReviewerSample("reported-transfer", true, extractor);
    assert.equal(result.ok, true); assert.equal(calls, 1);
    assert.deepEqual(JSON.parse(sent[1]!.content), { messages: [{ id: "reply", speaker: "payer", text: sampleText("reported-transfer") }] });
  });
  it("maps reported payment to a hold, never a receipt or confirmed evidence", () => {
    const output = modelOutput("payment_claim", sampleText("reported-transfer"), "INR 12,500", "yesterday");
    const rows = reviewerSampleCandidates(state, "reported-transfer", output);
    assert.equal(rows.length, 1); assert.equal(rows[0]!.evidence.reviewState, "candidate"); assert.equal(rows[0]!.quote, sampleText("reported-transfer"));
    assert.equal(reviewerEvidenceSchema.safeParse({ ...rows[0]!.evidence, reviewState: "operator_reviewed" }).success, false);
    const plan = assessSpecialistDemo(state, today, [...reviewedSampleEvidence(state), rows[0]!.evidence], { scenario: "off", amountMinor: 1, claimMinor: null, currency: "INR" });
    assert.ok(plan.reviewer.issues.some((i) => i.code === "payment_reported")); assert.equal(plan.task.kind, "review"); assert.equal(plan.task.owner, "Verifier"); assert.equal(plan.executionAuthorized, false);
    assert.equal(remainingCash(state), state.intake.cashDueMinor); assert.equal(state.pendingClaim, null);
  });
  it("preserves literal promise date and amount, never sets the case commitment", () => {
    const rows = reviewerSampleCandidates(state, "explicit-promise", modelOutput("promise_candidate", sampleText("explicit-promise"), "₹25,000", "12 December"));
    assert.deepEqual(rows[0]!.evidence.fact, { kind: "reported_promise", amountText: "₹25,000", dateText: "12 December" });
    assert.equal(state.policy.promise, null);
    assert.equal(reviewerSampleCandidates(state, "explicit-promise", modelOutput("promise_candidate", sampleText("explicit-promise"), "₹50,000", "12 December")).length, 0);
  });
  it("keeps restrictions conservative and rejects invented quotes, source IDs or extra authority fields", () => {
    const objection = { status: "candidates", candidates: [{ kind: "contact_objection", sourceId: "reply", quote: sampleText("contact-objection") }] };
    const row = reviewerSampleCandidates(state, "contact-objection", objection)[0]!;
    assert.equal(row.evidence.fact.kind, "contact_objection");
    assert.equal(reviewerSampleCandidates(state, "reported-transfer", objection).length, 0);
    assert.equal(reviewerSampleCandidates(state, "contact-objection", { ...objection, action: "send" }).length, 0);
    assert.equal(reviewerSampleCandidates(state, "contact-objection", { status: "candidates", candidates: [{ ...objection.candidates[0], sourceId: "other" }] }).length, 0);
    assert.equal(reviewerSampleCandidates(state, "contact-objection", { status: "abstain", reason: "ambiguous" }).length, 0);
    assert.equal(reviewerSampleCandidates(state, "contact-objection", { status: "unavailable", reason: "provider_unavailable" }).length, 0);
  });
});
