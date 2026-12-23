import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { appendEvidenceJournal, replayEvidenceJournal, type EvidenceJournalEvent, type EvidenceJournalRequest } from "./collectant-evidence-journal";
import { assessReviewer, type ReviewerEvidence } from "./collectant-reviewer";
import { planCollectantResolutionFromJournal } from "./collectant-resolution";
import { enrollCollectant, transitionCollectant } from "./collectant-workflow";

const scope = { organizationId: "org-a", actorId: "operator-a", role: "owner" };
const today = "2026-12-06";
const caseId = "case-a";
const row = (id: string, fact: ReviewerEvidence["fact"], recordedAtRevision = 1, reviewState: ReviewerEvidence["reviewState"] = "candidate", sourceKind: ReviewerEvidence["sourceKind"] = "operator_review"): ReviewerEvidence => ({ id, organizationId: scope.organizationId, caseId, recordedAtRevision, sourceReference: `sample-${id}`, reviewState, sourceKind, fact });
const command = (events: readonly EvidenceJournalEvent[], cmd: EvidenceJournalRequest["command"], caseRevision = 1, requestId = `req-${events.length + 1}`): EvidenceJournalRequest => ({ caseId, requestId, expectedCaseRevision: caseRevision, expectedEvidenceRevision: events.length, command: cmd });
const step = (events: readonly EvidenceJournalEvent[], cmd: EvidenceJournalRequest["command"], caseRevision = 1) => appendEvidenceJournal(events, command(events, cmd, caseRevision), scope, today, caseRevision, events.length);
const register = (e: ReviewerEvidence) => ({ kind: "register", evidence: e } as const);
const context = { organizationId: scope.organizationId, caseId, revision: 2, path: "collect", payer: "Correct payer", dueDate: "2026-11-01", remainingMinor: 10000, currency: "INR", missingDocument: false };

describe("Collectant evidence lifecycle", () => {
  it("preserves candidate source and original events while separately confirming reviewed facts", () => {
    const candidate = row("payer", { kind: "obligor", payer: "Correct payer" });
    const first = step([], register(candidate));
    assert.equal(assessReviewer(context, first.activeEvidence).status, "hold");
    const second = step(first.events, { kind: "confirm", evidenceId: candidate.id, reviewReference: "reviewed original signed agreement" });
    assert.equal(second.activeEvidence[0]!.reviewState, "operator_reviewed");
    assert.equal(second.records[0]!.reviewedBy, scope.actorId);
    assert.equal(second.records[0]!.reviewReference, "reviewed original signed agreement");
    assert.equal(second.events[0]!.command.kind === "register" && second.events[0]!.command.evidence.reviewState, "candidate");
    assert.equal(assessReviewer(context, second.activeEvidence).status, "references_reviewed");
    assert.deepEqual(replayEvidenceJournal(JSON.parse(JSON.stringify(second.events)), scope.organizationId, caseId, 2, 2).records, second.records);
  });
  it("rejects ordinary candidates without deleting their original evidence or allowing reuse", () => {
    const first = step([], register(row("draft", { kind: "agreement", reference: "outdated draft" })));
    const rejected = step(first.events, { kind: "reject", evidenceId: "draft", reviewReference: "not the signed version" });
    assert.equal(rejected.activeEvidence.length, 0); assert.equal(rejected.records[0]!.disposition, "rejected");
    assert.equal(rejected.events.length, 2);
    assert.throws(() => step(rejected.events, { kind: "confirm", evidenceId: "draft", reviewReference: "retry" }));
    assert.throws(() => step(rejected.events, register(row("draft", { kind: "agreement", reference: "another" }))));
    assert.throws(() => step(rejected.events, register({ ...row("new-id", { kind: "agreement", reference: "outdated draft" }), sourceReference: "sample-draft" })));
  });
  it("resolves ordinary contradictions only using a newer reviewed same-fact replacement", () => {
    const old = step([], register(row("old", { kind: "obligor", payer: "Wrong payer" }, 1, "operator_reviewed")));
    const next = step(old.events, register(row("new", { kind: "obligor", payer: "Correct payer" }, 2, "operator_reviewed")), 2);
    assert.ok(assessReviewer(context, next.activeEvidence).issues.some((i) => i.code === "obligor_conflict"));
    const resolved = step(next.events, { kind: "supersede", evidenceId: "old", replacementId: "new", reviewReference: "reviewed correction to contracting party" }, 2);
    assert.equal(resolved.records[0]!.disposition, "superseded"); assert.equal(resolved.records[0]!.replacementId, "new");
    assert.equal(assessReviewer(context, resolved.activeEvidence).status, "references_reviewed");
    assert.throws(() => step(next.events, { kind: "supersede", evidenceId: "new", replacementId: "old", reviewReference: "older" }, 2));
    const other = step(next.events, register(row("other", { kind: "agreement", reference: "SOW" }, 2, "operator_reviewed")), 2);
    assert.throws(() => step(other.events, { kind: "supersede", evidenceId: "old", replacementId: "other", reviewReference: "unrelated" }, 2));
  });
  it("keeps payment, dispute, contested delivery and objection holds active; AI reports cannot be promoted", () => {
    const facts: ReviewerEvidence["fact"][] = [{ kind: "reported_payment", amountText: "INR 500", dateText: null }, { kind: "dispute" }, { kind: "contact_objection" }, { kind: "delivery", status: "contested" }];
    for (const [i, fact] of facts.entries()) {
      const first = step([], register(row(`hold-${i}`, fact, 1, "candidate", "payer_reply")));
      assert.throws(() => step(first.events, { kind: "reject", evidenceId: `hold-${i}`, reviewReference: "dismiss" }));
      if (fact.kind === "reported_payment") assert.throws(() => step(first.events, { kind: "confirm", evidenceId: `hold-${i}`, reviewReference: "claim" }));
      if (fact.kind === "delivery") {
        const next = step(first.events, register(row("replacement", { kind: "delivery", status: "accepted" }, 2, "operator_reviewed")), 2);
        assert.throws(() => step(next.events, { kind: "supersede", evidenceId: `hold-${i}`, replacementId: "replacement", reviewReference: "dismiss" }, 2));
      }
    }
  });
  it("is idempotent on exact retries and fails on stale heads, mixed scope or incomplete history", () => {
    const req = command([], register(row("payer", { kind: "obligor", payer: "Correct payer" })));
    const first = appendEvidenceJournal([], req, scope, today, 1, 0);
    const retry = appendEvidenceJournal(first.events, req, scope, today, 2, 1);
    assert.equal(retry.replayed, true); assert.equal(retry.appended, null);
    assert.throws(() => appendEvidenceJournal(first.events, { ...req, requestId: "other" }, scope, today, 2, 1), /changed/);
    assert.throws(() => appendEvidenceJournal(first.events, req, { ...scope, actorId: "other" }, today, 2, 1));
    assert.throws(() => replayEvidenceJournal(first.events, "org-b", caseId, 1, 1));
    assert.throws(() => replayEvidenceJournal([], scope.organizationId, caseId, 1, 1));
    assert.throws(() => replayEvidenceJournal([{ ...first.events[0], caseRevision: 2 }], scope.organizationId, caseId, 1, 1));
    assert.throws(() => appendEvidenceJournal([], req, { ...scope, role: "viewer" }, today, 1, 0));
    assert.throws(() => step([], register({ ...row("foreign", { kind: "agreement", reference: "SOW" }), organizationId: "org-b" })));
  });
  it("uses the active journal projection for advisory planning and exposes both heads", () => {
    const enrolled = enrollCollectant([], caseId, { payer: "Correct payer", reference: "DEMO-1", currency: "INR", dueDate: "2026-11-01", cashDueMinor: 10000, blocker: "unknown" }, today);
    const state = transitionCollectant(enrolled, { type: "evidence", expectedRevision: 1, reference: "DEMO-AGREEMENT", kind: "obligor" }, today);
    const before = step([], register(row("payer", { kind: "obligor", payer: "Correct payer" })));
    const after = step(before.events, { kind: "confirm", evidenceId: "payer", reviewReference: "sample signed agreement" }, 2);
    const plan = planCollectantResolutionFromJournal({ organizationId: scope.organizationId, state, today, evidenceEvents: after.events, evidenceHead: after.revision });
    assert.equal(plan.revision, state.revision); assert.equal(plan.evidenceRevision, 2); assert.equal(plan.reviewer.status, "references_reviewed"); assert.equal(plan.executionAuthorized, false);
    assert.throws(() => planCollectantResolutionFromJournal({ organizationId: scope.organizationId, state, today, evidenceEvents: before.events, evidenceHead: after.revision }), /Incomplete/);
  });
});
