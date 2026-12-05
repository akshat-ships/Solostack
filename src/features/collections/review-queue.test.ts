import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyCaseEvent, newCollectionCase } from "./case-policy";
import { buildReviewQueue, projectReviewItem, recordReviewIntent, type ReviewSnapshot } from "./review-queue";
import { collectionEvidenceRpcArgs, collectionEvidenceSchema } from "./evidence-intake";

const s: ReviewSnapshot = {
  organizationId: "org-a", revision: 1, currency: "INR", clientId: "payer-a", today: "2026-12-05",
  state: applyCaseEvent(newCollectionCase("inv-a"), { id: "evt-a", on: "2026-12-01", type: "contact_verified", evidenceRef: "operator checked contact" }),
  observation: { invoiceId: "inv-a", dueDate: "2026-11-01", payableNow: 1000, cashReceived: 0, settled: false, cancelled: false, pendingClaim: false, remindersPaused: false },
};

describe("supervised review queue", () => {
  it("projects a recommendation and records manual review intent only", () => {
    const item = projectReviewItem(s)!;
    assert.equal(item.kind, "proposed_communication");
    assert.equal(item.action, "request_status");
    const receipt = recordReviewIntent(item.key, s, "accepted_for_manual_review");
    assert.equal(receipt.disposition, "accepted_for_manual_review");
    assert.deepEqual(buildReviewQueue([s, s], "org-a", [receipt]), []);
    assert.equal(buildReviewQueue([s, s], "org-a").length, 1);
  });
  it("invalidates a review after payment, a claim, pause, date or contact change", () => {
    const { key } = projectReviewItem(s)!;
    for (const fresh of [
      { ...s, observation: { ...s.observation, payableNow: 500, cashReceived: 500 } },
      { ...s, observation: { ...s.observation, payableNow: 0, settled: true } },
      { ...s, observation: { ...s.observation, pendingClaim: true } },
      { ...s, observation: { ...s.observation, remindersPaused: true } },
      { ...s, today: "2026-12-06" },
      { ...s, clientId: "payer-b" },
    ]) assert.throws(() => recordReviewIntent(key, fresh, "accepted_for_manual_review"));
  });
  it("invalidates reviews after new evidence and refuses mixed workspaces", () => {
    const fresh = { ...s, revision: 2, state: applyCaseEvent(s.state, { id: "evt-b", on: "2026-12-05", evidenceRef: "operator confirmed dispute", type: "dispute_opened" }) };
    const item = projectReviewItem(fresh)!;
    assert.equal(item.kind, "internal_review");
    assert.equal(item.action, "review_dispute");
    assert.throws(() => recordReviewIntent(projectReviewItem(s)!.key, fresh, "declined"));
    assert.throws(() => buildReviewQueue([s, { ...s, organizationId: "org-b" }], "org-a"));
    assert.throws(() => buildReviewQueue([s, fresh], "org-a"));
  });
  it("suppresses only the precise reviewed invoice revision in the active workspace", () => {
    const key = projectReviewItem(s)!.key;
    const receipt = recordReviewIntent(key, s, "declined");
    assert.equal(buildReviewQueue([s], "org-a", [receipt]).length, 0);
    for (const changed of [{ ...receipt, invoiceId: "inv-b" }, { ...receipt, organizationId: "org-b" }, { ...receipt, revision: 2 }]) {
      assert.equal(buildReviewQueue([s], "org-a", [changed]).length, 1);
    }
    assert.equal(buildReviewQueue([{ ...s, today: "2026-12-06" }], "org-a", [receipt]).length, 1);
    assert.equal(buildReviewQueue([{ ...s, observation: { ...s.observation, payableNow: 750, cashReceived: 250 } }], "org-a", [receipt]).length, 1);
  });
});

describe("manual collection evidence", () => {
  const base = { invoiceId: "123e4567-e89b-42d3-a456-426614174000", eventId: "123e4567-e89b-42d3-a456-426614174001", expectedRevision: 0, evidenceRef: "  approved email thread  " };
  it("routes a promise without accepting a caller's ledger baseline", () => {
    const parsed = collectionEvidenceSchema.parse({ ...base, kind: "promise_confirmed", date: "2026-12-06", amount: 1234.50 });
    assert.deepEqual(collectionEvidenceRpcArgs(parsed), { p_invoice_id: base.invoiceId, p_event_id: base.eventId, p_expected_revision: 0, p_kind: "promise_confirmed", p_evidence_ref: "approved email thread", p_promise_amount: 1234.50, p_promise_date: "2026-12-06" });
    assert.equal(collectionEvidenceSchema.safeParse({ ...base, kind: "promise_confirmed", date: "2026-12-06", amount: 1000, cashReceivedAtConfirmation: 1000 }).success, false);
  });
  it("rejects malformed evidence, authority fields, and unsupported transitions", () => {
    for (const payload of [
      { ...base, kind: "paused", actorId: "attacker" },
      { ...base, kind: "paused", evidenceRef: " " },
      { ...base, kind: "promise_confirmed", date: "2026-02-30", amount: 10 },
      { ...base, kind: "promise_confirmed", date: "2026-12-06", amount: 10.001 },
      { ...base, kind: "contact_attempted", action: "review_dispute" },
      { ...base, kind: "payment_verified" },
    ]) assert.equal(collectionEvidenceSchema.safeParse(payload).success, false);
  });
});
