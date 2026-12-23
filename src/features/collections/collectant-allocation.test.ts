import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { planAllocationCommit, prepareAllocation, recoverAllocationRetry, type AllocationSnapshot, type AllocationRequest } from "./collectant-allocation";
import { createCollectantAllocationService, type CollectantAllocationRepository } from "./collectant-allocation-service";
import { appendCollectantRequest, replayCollectantJournal } from "./collectant-journal";
import { appendEvidenceJournal } from "./collectant-evidence-journal";
import { remainingCash } from "./collectant-workflow";

const scope = { organizationId: "org-a", actorId: "actor-a", role: "owner" };
const enrolled = "2026-11-01", today = "2026-12-06", now = `${today}T12:00:00Z`;
const caseId = "case-a";
function fixture(): AllocationSnapshot {
  const journal = appendCollectantRequest([], { kind: "enroll", caseId, requestId: "enroll", intake: { payer: "Sample payer", reference: "DEMO-1", currency: "INR", dueDate: enrolled, cashDueMinor: 100000, blocker: "unknown" } }, scope, enrolled);
  const evidence = appendEvidenceJournal([], { caseId, requestId: "evidence", expectedCaseRevision: 1, expectedEvidenceRevision: 0, command: { kind: "register", evidence: { id: "payer", organizationId: scope.organizationId, caseId, recordedAtRevision: 1, sourceReference: "signed-demo-agreement", sourceKind: "agreement", reviewState: "operator_reviewed", fact: { kind: "obligor", payer: "Sample payer" } } } }, scope, enrolled, 1, 0);
  return { caseHead: 1, caseEvents: journal.events, evidenceHead: 1, evidenceEvents: evidence.events, completeAllocationRegistry: true, manualReceiptsReconciled: true, sourceVersions: { "credit-a": { sourceReference: "sample-statement-row", version: "v1" } }, verification: { targetCase: { organizationId: scope.organizationId, caseId, revision: 1, payerId: "payer-a", invoiceReference: "DEMO-1", currency: "INR", remainingMinor: 100000, enrolledAt: `${enrolled}T00:00:00Z` }, otherCases: [], claim: null, credits: [{ organizationId: scope.organizationId, creditId: "credit-a", accountId: "account-a", transferReference: "DEMO-UTR", payerId: "payer-a", invoiceReference: "DEMO-1", amountMinor: 40000, currency: "INR", postedAt: `${today}T10:00:00Z`, source: "bank_import", status: "posted" }], existingAllocations: [] } };
}
const requestFor = (snapshot: AllocationSnapshot): AllocationRequest => ({ caseId, requestId: "allocation-a", expectedCaseRevision: snapshot.caseHead, expectedEvidenceRevision: snapshot.evidenceHead, proposalKey: prepareAllocation(snapshot, scope, caseId, today, now).proposalKey, reviewReference: "reviewed-statement-row" });
function commitSnapshot(snapshot: AllocationSnapshot, plan: ReturnType<typeof planAllocationCommit>): AllocationSnapshot { return { ...snapshot, caseHead: plan.receipt.committedCaseRevision, caseEvents: [...snapshot.caseEvents, plan.caseEvent], verification: { ...snapshot.verification, targetCase: { ...snapshot.verification.targetCase, revision: plan.receipt.committedCaseRevision, remainingMinor: plan.receipt.remainingAfterMinor }, existingAllocations: [...snapshot.verification.existingAllocations, plan.allocation] } }; }

describe("Collectant allocation transaction plan", () => {
  it("binds explicit review to exact source and heads and proposes one partial receipt atomically", () => {
    const initial = fixture(), request = requestFor(initial);
    const plan = planAllocationCommit(initial, request, scope, today, now, (p, ref) => p.creditId === "credit-a" && ref === "reviewed-statement-row");
    assert.equal(plan.receipt.remainingAfterMinor, 60000); assert.equal(plan.receipt.amountMinor, 40000);
    assert.equal(plan.receipt.provenance, "reviewed_bank_allocation"); assert.equal(plan.caseEvent.kind, "command");
    assert.equal(initial.caseEvents.length, 1);
    const committed = commitSnapshot(initial, plan);
    const state = replayCollectantJournal(committed.caseEvents, scope.organizationId, caseId).state;
    assert.equal(remainingCash(state), 60000); assert.equal(state.receipts[0]!.provenance, "operator_attested");
    assert.deepEqual(recoverAllocationRetry(committed, request, scope, plan.receipt), plan.receipt);
    assert.throws(() => prepareAllocation(committed, scope, caseId, today, now), /already_allocated/);
    assert.throws(() => recoverAllocationRetry({ ...committed, verification: { ...committed.verification, existingAllocations: [] } }, request, scope, plan.receipt), /Incomplete/);
    assert.throws(() => recoverAllocationRetry(committed, { ...request, reviewReference: "changed" }, scope, plan.receipt));
  });
  it("supports exact full allocation while preserving distinct payment claims and restrictions", () => {
    let initial = fixture();
    const claim = appendCollectantRequest(initial.caseEvents, { kind: "command", caseId, requestId: "claim", command: { type: "claim", reference: "sample-paid-claim", status: "reported", expectedRevision: 1 } }, scope, today);
    initial = { ...initial, caseHead: 2, caseEvents: claim.events, verification: { ...initial.verification, targetCase: { ...initial.verification.targetCase, revision: 2 }, credits: initial.verification.credits.map((c) => ({ ...c, amountMinor: 100000 })) } };
    const plan = planAllocationCommit(initial, requestFor(initial), scope, today, now, () => true);
    const state = replayCollectantJournal([...initial.caseEvents, plan.caseEvent], scope.organizationId, caseId).state;
    assert.equal(remainingCash(state), 0); assert.equal(state.pendingClaim, "sample-paid-claim");
  });
  it("refuses changed source, stale heads, missing evidence and unauthorized approval", () => {
    const initial = fixture(), req = requestFor(initial);
    assert.throws(() => planAllocationCommit(initial, req, scope, today, now, () => false), /authority|unavailable/);
    assert.throws(() => planAllocationCommit({ ...initial, sourceVersions: { "credit-a": { sourceReference: "sample-statement-row", version: "v2" } } }, req, scope, today, now, () => true), /proposal changed/);
    assert.throws(() => planAllocationCommit(initial, { ...req, expectedEvidenceRevision: 0 }, scope, today, now, () => true), /changed/);
    assert.throws(() => planAllocationCommit(initial, { ...req, amountMinor: 1 }, scope, today, now, () => true));
    assert.throws(() => prepareAllocation({ ...initial, evidenceHead: 0, evidenceEvents: [] }, scope, caseId, today, now), /evidence conflicts/);
    assert.throws(() => prepareAllocation({ ...initial, completeAllocationRegistry: false }, scope, caseId, today, now), /incomplete/);
    assert.throws(() => prepareAllocation({ ...initial, manualReceiptsReconciled: false }, scope, caseId, today, now), /incomplete/);
    assert.throws(() => prepareAllocation({ ...initial, sourceVersions: {} }, scope, caseId, today, now), /source version/);
    assert.throws(() => prepareAllocation(initial, { ...scope, organizationId: "other" }, caseId, today, now));
  });
  it("never allocates ambiguous, reversed, non-bank or overpaid credits", () => {
    const snapshot = fixture(), credit = snapshot.verification.credits[0]!;
    for (const variant of [{ ...credit, status: "reversed" as const }, { ...credit, source: "payer_claim" as const }, { ...credit, amountMinor: 100001 }, { ...credit, currency: "USD" as const }]) {
      assert.throws(() => prepareAllocation({ ...snapshot, verification: { ...snapshot.verification, credits: [variant] } }, scope, caseId, today, now), /requires review/);
    }
  });
});

describe("allocation repository transaction contract", () => {
  it("commits only once on concurrent retries, and rolls back rejected or conflicted plans", async () => {
    let snapshot = fixture(), prior: ReturnType<typeof planAllocationCommit>["receipt"] | null = null, authorized = false, member = true;
    const repo: CollectantAllocationRepository = {
      async read() { if (!member) throw new Error("Unavailable"); return snapshot; },
      async transact(_scope, _id, requestId, plan) {
        if (!member) throw new Error("Unavailable");
        const { commit, result } = plan(snapshot, prior?.request.requestId === requestId ? prior : null, () => authorized);
        if (commit) { snapshot = commitSnapshot(snapshot, commit); prior = commit.receipt; }
        return result;
      },
    };
    const service = createCollectantAllocationService(repo, async () => scope, () => ({ today, now }));
    const preview = await service.preview(caseId);
    const req = { ...requestFor(snapshot), proposalKey: preview.proposalKey };
    await assert.rejects(() => service.confirm(req)); assert.equal(snapshot.caseHead, 1);
    authorized = true;
    const results = await Promise.all([service.confirm(req), service.confirm(req)]);
    assert.equal(results.filter((r) => r.replayed).length, 1); assert.equal(snapshot.caseHead, 2); assert.equal(snapshot.verification.existingAllocations.length, 1);
    await assert.rejects(() => service.confirm({ ...req, requestId: "other" }), /changed/);
    member = false; await assert.rejects(() => service.confirm(req));
  });
});
