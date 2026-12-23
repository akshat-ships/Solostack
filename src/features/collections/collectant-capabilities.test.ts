import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assessReviewer, type ReviewerContext, type ReviewerEvidence } from "./collectant-reviewer";
import { assessVerifier, type VerifierCase, type VerifierCredit, type VerifierClaim, type VerifierAllocation } from "./collectant-verifier";
import { planCollectantResolution } from "./collectant-resolution";
import { enrollCollectant, transitionCollectant, remainingCash } from "./collectant-workflow";

const ctx: ReviewerContext = { organizationId: "org-a", caseId: "case-a", revision: 4, path: "recover", payer: "Sample agency", dueDate: "2026-11-01", currency: "INR", remainingMinor: 100000, missingDocument: false };
const evidence = (id: string, fact: ReviewerEvidence["fact"], patch: Partial<ReviewerEvidence> = {}): ReviewerEvidence => ({ id, organizationId: ctx.organizationId, caseId: ctx.caseId, recordedAtRevision: 1, sourceReference: `sample-${id}`, sourceKind: "operator_review", reviewState: "operator_reviewed", fact, ...patch });
const complete = [evidence("payer", { kind: "obligor", payer: "Sample agency" }), evidence("agreement", { kind: "agreement", reference: "sample-sow" }), evidence("delivery", { kind: "delivery", status: "accepted" })];

describe("Reviewer structured evidence", () => {
  it("requires reviewed agreement and delivery evidence on recovery path; candidates do not qualify", () => {
    const result = assessReviewer(ctx, [complete[0], { ...complete[1], reviewState: "candidate" }, { ...complete[2], sourceKind: "payer_reply" }]);
    assert.equal(result.status, "hold");
    assert.deepEqual(result.issues.map((i) => i.code), ["missing_agreement", "missing_delivery", "unreviewed_candidates"]);
    const ready = assessReviewer(ctx, complete);
    assert.equal(ready.status, "references_reviewed"); assert.equal(ready.independentlyVerified, false); assert.equal(ready.executionAuthorized, false);
  });
  it("flags conflicting obligor, due date, currency, balance and contested delivery", () => {
    const result = assessReviewer(ctx, [...complete, evidence("other", { kind: "obligor", payer: "Other entity" }), evidence("date", { kind: "due_date", date: "2026-12-01" }), evidence("cash", { kind: "collectible_cash", amountMinor: 100000, currency: "USD" }), evidence("contested", { kind: "delivery", status: "contested" })]);
    assert.equal(result.status, "hold");
    assert.deepEqual(result.issues.map((i) => i.code), ["obligor_conflict", "delivery_contested", "due_date_conflict", "balance_conflict"]);
    assert.deepEqual(result.issues[0]!.evidenceIds, ["other"]);
  });
  it("treats reported objection and dispute as hold even before candidate review", () => {
    const result = assessReviewer(ctx, [...complete, evidence("objection", { kind: "contact_objection" }, { reviewState: "candidate" })]);
    assert.equal(result.status, "hold"); assert.equal(result.issues[0]!.code, "restriction_reported");
  });
  it("distinguishes provided documents from acknowledged documents, and upstream claims from cash", () => {
    const requested = evidence("request", { kind: "document_requirement", reference: "PO-1", status: "requested" });
    const provided = evidence("provided", { kind: "document_requirement", reference: "PO-1", status: "provided" });
    const input = { ...ctx, path: "collect", missingDocument: true };
    assert.equal(assessReviewer(input, [complete[0], requested, provided]).issues[0]!.code, "document_unresolved");
    const ack = evidence("ack", { kind: "document_requirement", reference: "PO-1", status: "acknowledged" }, { recordedAtRevision: 2 });
    assert.equal(assessReviewer(input, [complete[0], requested, provided, ack]).status, "references_reviewed");
    assert.equal(assessReviewer(input, [complete[0], requested, ack, { ...requested, id: "new-request", recordedAtRevision: 3 }]).issues[0]!.code, "document_unresolved");
    const agency = assessReviewer({ ...ctx, path: "coordinate" }, [complete[0], evidence("agency", { kind: "agency_dependency", status: "reported_released" })]);
    assert.equal(agency.status, "references_reviewed"); assert.deepEqual(agency.upstreamClaimEvidenceIds, ["agency"]); assert.equal(agency.upstreamIsCreditorCash, false);
    assert.equal(assessReviewer({ ...ctx, path: "coordinate" }, [complete[0]]).issues[0]!.code, "agency_dependency_unknown");
  });
  it("rejects mixed scopes, duplicated IDs or unsupported authority fields", () => {
    assert.throws(() => assessReviewer(ctx, [complete[0], { ...complete[1], organizationId: "org-b" }]));
    assert.throws(() => assessReviewer(ctx, [complete[0], complete[0]]));
    assert.throws(() => assessReviewer(ctx, [{ ...complete[0], recordedAtRevision: 5 }]));
    assert.throws(() => assessReviewer(ctx, [{ ...complete[0], verified: true }]));
  });
});

const targetCase: VerifierCase = { organizationId: "org-a", caseId: "case-a", revision: 4, payerId: "payer-a", invoiceReference: "INV-A", currency: "INR", remainingMinor: 100000, enrolledAt: "2026-11-01T00:00:00Z" };
const credit: VerifierCredit = { organizationId: "org-a", creditId: "credit-a", accountId: "account-a", transferReference: "UTR-123", payerId: "payer-a", invoiceReference: "INV-A", amountMinor: 50000, currency: "INR", postedAt: "2026-12-01T00:00:00Z", source: "bank_import", status: "posted" };
const claim: VerifierClaim = { organizationId: "org-a", caseId: "case-a", claimId: "claim-a", amountMinor: 50000, currency: "INR", transferReference: "UTR-123" };
const allocation: VerifierAllocation = { organizationId: "org-a", accountId: "account-a", transferReference: "UTR-123", caseId: "case-other", amountMinor: 20000, currency: "INR" };
const input = { targetCase, otherCases: [] as VerifierCase[], claim: claim as VerifierClaim | null, credits: [credit], existingAllocations: [] as VerifierAllocation[], asOf: "2026-12-06T00:00:00Z" };
const reason = (patch: Partial<typeof input>) => { const result = assessVerifier({ ...input, ...patch }); assert.equal(result.status, "review"); return result.status === "review" ? result.reason : undefined; };

describe("Verifier conservative matching", () => {
  it("proposes partial or exact full allocation but never independently verifies or executes", () => {
    const partial = assessVerifier(input);
    assert.equal(partial.status, "match_proposed");
    if (partial.status !== "match_proposed") throw new Error("Expected proposal");
    assert.equal(partial.remainingAfterMinor, 50000); assert.equal(partial.allocationKind, "partial"); assert.equal(partial.independentlyVerified, false); assert.equal(partial.executionAuthorized, false);
    const full = assessVerifier({ ...input, claim: null, credits: [{ ...credit, amountMinor: 100000 }] });
    assert.equal(full.status === "match_proposed" && full.allocationKind, "full");
  });
  it("rejects amount-only matches, claim-only transfers, unposted credits and native ledger replay", () => {
    assert.equal(reason({ credits: [{ ...credit, payerId: null, invoiceReference: null }] }), "insufficient_identity");
    assert.equal(reason({ claim: null, credits: [{ ...credit, invoiceReference: null }] }), "insufficient_identity");
    for (const source of ["payer_claim", "operator_attested", "native_ledger"] as const) assert.equal(reason({ credits: [{ ...credit, source }] }), "no_posted_bank_credit");
    for (const status of ["pending", "reversed"] as const) assert.equal(reason({ credits: [{ ...credit, status }] }), "no_posted_bank_credit");
  });
  it("rejects competing credits, cases, duplicates and existing allocations", () => {
    assert.equal(reason({ credits: [credit, { ...credit, creditId: "credit-b" }] }), "ambiguous_credit");
    assert.equal(reason({ credits: [credit, { ...credit, creditId: "credit-b", status: "reversed" }] }), "duplicate_transfer");
    assert.equal(reason({ otherCases: [{ ...targetCase, caseId: "case-b" }] }), "ambiguous_case");
    assert.equal(reason({ existingAllocations: [allocation] }), "already_allocated");
  });
  it("holds mismatched amount, currency, identity and dates or overpayment", () => {
    assert.equal(reason({ claim: { ...claim, currency: "USD" } }), "claim_currency_mismatch");
    assert.equal(reason({ credits: [{ ...credit, currency: "USD" }] }), "currency_mismatch");
    assert.equal(reason({ credits: [{ ...credit, amountMinor: 50001 }] }), "amount_mismatch");
    assert.equal(reason({ claim: null, credits: [{ ...credit, amountMinor: 100001 }] }), "overpayment");
    assert.equal(reason({ credits: [{ ...credit, payerId: "other" }] }), "conflicting_identity");
    assert.equal(reason({ credits: [{ ...credit, postedAt: targetCase.enrolledAt }] }), "historical_credit");
    assert.equal(reason({ credits: [{ ...credit, postedAt: "2026-12-07T00:00:00Z" }] }), "historical_credit");
  });
  it("rejects cross-workspace rows even if not selected, mismatched claim and caller authority", () => {
    assert.throws(() => assessVerifier({ ...input, credits: [credit, { ...credit, creditId: "foreign", organizationId: "org-b" }] }));
    assert.throws(() => assessVerifier({ ...input, claim: { ...claim, caseId: "case-b" } }));
    assert.throws(() => assessVerifier({ ...input, executionAuthorized: true }));
    assert.throws(() => assessVerifier({ ...input, credits: [{ ...credit, amountMinor: 1.5 }] }));
  });
});

describe("Collectant capability orchestration", () => {
  const today = "2026-12-06";
  const enrolled = enrollCollectant([], "case-a", { payer: ctx.payer, reference: "INV-A", currency: "INR", dueDate: ctx.dueDate, cashDueMinor: 100000, blocker: "unknown" }, today);
  const reviewed = transitionCollectant(enrolled, { type: "evidence", expectedRevision: 1, reference: "sample agreement", kind: "obligor" }, today);
  const ready = transitionCollectant(reviewed, { type: "contact", expectedRevision: 2, reference: "sample contact", status: "authorized" }, today);
  it("supersedes communication recommendations on evidence conflict or proposed payment without mutating state", () => {
    const base = { organizationId: ctx.organizationId, state: ready, today, evidence: [complete[0]] };
    assert.equal(planCollectantResolution(base).task.kind, "proposal");
    const held = planCollectantResolution({ ...base, evidence: [complete[0], evidence("conflict", { kind: "obligor", payer: "Other entity" })] });
    assert.equal(held.task.owner, "Reviewer"); assert.equal(held.task.kind, "review");
    const result = planCollectantResolution({ ...base, verification: { ...input, targetCase: { ...targetCase, revision: ready.revision } } });
    assert.equal(result.task.owner, "Verifier"); assert.equal(result.task.kind, "review"); assert.equal(result.executionAuthorized, false);
    assert.equal(remainingCash(ready), 100000); assert.equal(ready.revision, 3);
  });
  it("refuses stale matching snapshots", () => {
    assert.throws(() => planCollectantResolution({ organizationId: ctx.organizationId, state: ready, today, evidence: [complete[0]], verification: input }), /stale/);
  });
});
