import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { prepareIntervention, planInterventionApproval, planInterventionCompletion, recoverInterventionRetry, type InterventionSnapshot, type InterventionRequest, type InterventionApproval, type InterventionRecord } from "./collectant-intervention";
import { createCollectantInterventionService, type CollectantInterventionRepository } from "./collectant-intervention-service";
import { appendCollectantRequest, replayCollectantJournal } from "./collectant-journal";
import { appendEvidenceJournal } from "./collectant-evidence-journal";
import { remainingCash } from "./collectant-workflow";

const scope = { organizationId: "org-a", actorId: "actor-a", role: "owner" };
const caseId = "case-a", today = "2026-12-06", approvedAt = `${today}T09:00:00Z`, performedAt = `${today}T10:00:00Z`, now = `${today}T11:00:00Z`;
function fixture(): InterventionSnapshot {
  let j = appendCollectantRequest([], { kind: "enroll", caseId, requestId: "enroll", intake: { payer: "Sample payer", reference: "DEMO-1", currency: "INR", dueDate: "2026-11-01", cashDueMinor: 100000, blocker: "unknown" } }, scope, today);
  j = appendCollectantRequest(j.events, { kind: "command", caseId, requestId: "obligor", command: { type: "evidence", kind: "obligor", reference: "demo-agreement", expectedRevision: 1 } }, scope, today);
  j = appendCollectantRequest(j.events, { kind: "command", caseId, requestId: "contact", command: { type: "contact", status: "authorized", reference: "demo-contact", expectedRevision: 2 } }, scope, today);
  const e = appendEvidenceJournal([], { caseId, requestId: "reviewed-payer", expectedCaseRevision: 3, expectedEvidenceRevision: 0, command: { kind: "register", evidence: { id: "payer", organizationId: scope.organizationId, caseId, recordedAtRevision: 3, sourceReference: "demo-agreement", sourceKind: "agreement", reviewState: "operator_reviewed", fact: { kind: "obligor", payer: "Sample payer" } } } }, scope, today, 3, 0);
  return { caseHead: 3, caseEvents: j.events, evidenceHead: 1, evidenceEvents: e.events, contact: { organizationId: scope.organizationId, caseId, reference: "authorized-finance-contact", version: "v1", channel: "email", authorized: true, objection: false }, payment: { version: "p1", remainingMinor: 100000, currency: "INR", reconciliationClear: true }, manualOwnershipClear: true };
}
const approveRequest = (s: InterventionSnapshot): Extract<InterventionRequest, { kind: "approve" }> => ({ kind: "approve", caseId, requestId: "approval-a", expectedCaseRevision: s.caseHead, expectedEvidenceRevision: s.evidenceHead, proposalKey: prepareIntervention(s, scope, caseId, today).proposalKey, reviewReference: "reviewed-task" });
const advance = (s: InterventionSnapshot, commit: ReturnType<typeof planInterventionApproval>): InterventionSnapshot => ({ ...s, caseHead: commit.record.committedCaseRevision, caseEvents: [...s.caseEvents, commit.caseEvent] });
const approved = () => { const s = fixture(); const req = approveRequest(s); const commit = planInterventionApproval(s, req, scope, today, approvedAt, () => true); if (commit.record.kind !== "approve") throw new Error("Expected approval"); return { initial: s, snapshot: advance(s, commit), approval: commit.record, req }; };
const completion = (s: InterventionSnapshot, a: InterventionApproval): Extract<InterventionRequest, { kind: "complete" }> => ({ kind: "complete", caseId, requestId: "completion-a", expectedCaseRevision: s.caseHead, expectedEvidenceRevision: s.evidenceHead, approvalId: a.id, actualActionReference: "actual-demo-reply" });

describe("supervised manual intervention", () => {
  it("records approval separately from actual completion and preserves cash", () => {
    const { initial, snapshot, approval, req } = approved();
    const afterApproval = replayCollectantJournal(snapshot.caseEvents, scope.organizationId, caseId).state;
    assert.equal(initial.caseHead, 3); assert.equal(afterApproval.policy.attempts, 0);
    assert.equal(approval.proposal.action, "request_status");
    assert.deepEqual(recoverInterventionRetry(snapshot, req, scope, approval), approval);
    const request = completion(snapshot, approval);
    const commit = planInterventionCompletion(snapshot, request, scope, today, now, approval, (p, ref) => p.contactReference === "authorized-finance-contact" && ref === "actual-demo-reply" ? { performedAt } : null);
    const final = advance(snapshot, commit);
    const state = replayCollectantJournal(final.caseEvents, scope.organizationId, caseId).state;
    assert.equal(state.policy.attempts, 1); assert.equal(state.approval, null); assert.equal(remainingCash(state), 100000);
    assert.equal(commit.record.kind, "complete"); assert.deepEqual(recoverInterventionRetry(final, request, scope, commit.record), commit.record);
    assert.throws(() => planInterventionCompletion(final, { ...request, expectedCaseRevision: final.caseHead }, scope, today, now, approval, () => ({ performedAt })), /stale/);
    assert.throws(() => prepareIntervention(final, scope, caseId, today), /No eligible/);
  });
  it("blocks approval when route, payment evidence, ownership or restrictions are unresolved", () => {
    const s = fixture();
    for (const patch of [{ contact: { ...s.contact, objection: true } }, { contact: { ...s.contact, authorized: false } }, { contact: { ...s.contact, organizationId: "other" } }, { payment: { ...s.payment, reconciliationClear: false } }, { payment: { ...s.payment, remainingMinor: 50000 } }, { manualOwnershipClear: false }, { evidenceHead: 0, evidenceEvents: [] }]) assert.throws(() => prepareIntervention({ ...s, ...patch }, scope, caseId, today));
    assert.throws(() => planInterventionApproval(s, approveRequest(s), scope, today, now, () => false), /authority/);
    const objection = appendEvidenceJournal(s.evidenceEvents, { caseId, requestId: "objection", expectedCaseRevision: 3, expectedEvidenceRevision: 1, command: { kind: "register", evidence: { id: "objection", organizationId: scope.organizationId, caseId, recordedAtRevision: 3, sourceReference: "demo-objection", sourceKind: "payer_reply", reviewState: "candidate", fact: { kind: "contact_objection" } } } }, scope, today, 3, 1);
    assert.throws(() => prepareIntervention({ ...s, evidenceHead: 2, evidenceEvents: objection.events }, scope, caseId, today), /No eligible/);
  });
  it("refuses stale approval, changed contact/payment version, missing actual evidence and invalid chronology", () => {
    const { snapshot, approval } = approved(), request = completion(snapshot, approval);
    for (const patch of [{ contact: { ...snapshot.contact, version: "v2" } }, { payment: { ...snapshot.payment, version: "p2" } }, { manualOwnershipClear: false }]) assert.throws(() => planInterventionCompletion({ ...snapshot, ...patch }, request, scope, today, now, approval, () => ({ performedAt })));
    assert.throws(() => planInterventionCompletion(snapshot, { ...request, expectedEvidenceRevision: 0 }, scope, today, now, approval, () => ({ performedAt })), /changed/);
    assert.throws(() => planInterventionCompletion(snapshot, request, scope, "2026-12-07", "2026-12-07T12:00:00Z", approval, () => ({ performedAt })), /stale/);
    assert.throws(() => planInterventionCompletion(snapshot, request, { ...scope, actorId: "other" }, today, now, approval, () => ({ performedAt })));
    for (const actual of [null, { performedAt: `${today}T08:00:00Z` }, { performedAt: `${today}T12:00:00Z` }]) assert.throws(() => planInterventionCompletion(snapshot, request, scope, today, now, approval, () => actual), /unavailable or out of sequence/);
    assert.throws(() => planInterventionCompletion(snapshot, { ...request, performedAt }, scope, today, now, approval, () => ({ performedAt })));
  });
});

describe("intervention repository transaction contract", () => {
  it("commits once under retry, requires actual source and never contacts anyone", async () => {
    let snapshot = fixture(), authorized = true, actualAvailable = false;
    const records: InterventionRecord[] = [];
    const repo: CollectantInterventionRepository = { async read() { return snapshot; }, async transact(_scope, request, plan) {
      const prior = records.find((r) => r.request.requestId === request.requestId) ?? null;
      const approval = request.kind === "complete" ? records.find((r): r is InterventionApproval => r.kind === "approve" && r.id === request.approvalId) ?? null : null;
      const { commit, result } = plan(snapshot, prior, approval, { approve: () => authorized, resolveActual: () => actualAvailable ? { performedAt } : null });
      if (commit) { if (commit.record.kind === "complete" && records.some((r) => r.kind === "complete" && (r.approvalId === (commit.record as typeof r).approvalId || r.actualActionReference === (commit.record as typeof r).actualActionReference))) throw new Error("Duplicate completion"); snapshot = advance(snapshot, commit); records.push(commit.record); }
      return result;
    } };
    const service = createCollectantInterventionService(repo, async () => scope, () => ({ today, now: actualAvailable ? now : approvedAt }));
    const request = approveRequest(snapshot); authorized = false; await assert.rejects(() => service.submit(request)); assert.equal(records.length, 0);
    authorized = true; const a = await service.submit(request); if (a.record.kind !== "approve") throw new Error("Expected approval");
    const req = completion(snapshot, a.record); await assert.rejects(() => service.submit(req)); assert.equal(records.length, 1);
    actualAvailable = true; const results = await Promise.all([service.submit(req), service.submit(req)]);
    assert.equal(results.filter((r) => r.replayed).length, 1); assert.equal(records.length, 2); assert.equal(replayCollectantJournal(snapshot.caseEvents, scope.organizationId, caseId).state.policy.attempts, 1);
  });
});
