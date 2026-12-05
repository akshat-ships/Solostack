import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyCaseEvent, decideCollection, newCollectionCase, type CaseEvent, type InvoiceObservation, type CollectionCase } from "./case-policy";

// Synthetic scenarios inspired by reported interviews, not actual case logs.
const invoice: InvoiceObservation = { invoiceId: "inv-1", dueDate: "2026-11-01", payableNow: 45000, cashReceived: 0, settled: false, cancelled: false, pendingClaim: false, remindersPaused: false };
type EventInput = CaseEvent extends infer E ? E extends CaseEvent ? Omit<E, "id" | "evidenceRef"> : never : never;
const add = (s: CollectionCase, e: EventInput) => applyCaseEvent(s, { ...e, id: `evt-${s.eventIds.length}`, evidenceRef: "synthetic-evidence" });
const start = () => add(newCollectionCase(invoice.invoiceId), { type: "contact_verified", on: "2026-11-01" });
const decide = (s: CollectionCase, patch: Partial<InvoiceObservation> = {}, today = "2026-12-05") => decideCollection(s, { ...invoice, ...patch }, today);

describe("collection policy scenarios", () => {
  it("requires a verified contact before proposing outreach", () => {
    assert.deepEqual(decide(newCollectionCase(invoice.invoiceId)), { kind: "review", action: "verify_contact" });
  });
  it("resolves an administrative blocker rather than sending generic reminders", () => {
    for (const [blocker, action] of [["missing_document", "resolve_document"], ["approval_pending", "identify_approver"], ["cash_shortfall", "request_payment_plan"], ["agency_dependency", "clarify_dependency"]] as const) {
      const s = add(start(), { type: "blocker_confirmed", blocker, on: "2026-11-02" });
      assert.deepEqual(decide(s), { kind: "proposal", action, requiresApproval: true });
    }
  });
  it("honours a promise through its agreed date, then proposes exactly one follow-up before escalation", () => {
    let s = add(start(), { type: "promise_confirmed", on: "2026-12-01", date: "2026-12-04", amount: 45000, cashReceivedAtConfirmation: 0 });
    assert.deepEqual(decide(s, {}, "2026-12-04"), { kind: "wait", reason: "promise_pending", reviewOn: "2026-12-05" });
    assert.deepEqual(decide(s), { kind: "proposal", action: "follow_up_commitment", requiresApproval: true });
    s = add(s, { type: "contact_attempted", action: "follow_up_commitment", on: "2026-12-05" });
    assert.deepEqual(decide(s), { kind: "review", action: "review_escalation" });
  });
  it("does not mislabel a commitment as broken after partial or full receipt", () => {
    const s = add(start(), { type: "promise_confirmed", on: "2026-12-01", date: "2026-12-04", amount: 10000, cashReceivedAtConfirmation: 0 });
    assert.deepEqual(decide(s, { cashReceived: 10000, payableNow: 35000 }), { kind: "review", action: "review_balance" });
    assert.deepEqual(decide(s, { cashReceived: 45000, payableNow: 0, settled: true }), { kind: "closed", reason: "settled" });
  });
  it("stops repeated unanswered chasing and respects cooldown", () => {
    let s = add(start(), { type: "blocker_confirmed", blocker: "unresponsive", on: "2026-11-02" });
    s = add(s, { type: "contact_attempted", action: "request_status", on: "2026-11-03" });
    assert.deepEqual(decide(s, {}, "2026-11-04"), { kind: "wait", reason: "cooldown", reviewOn: "2026-11-06" });
    s = add(s, { type: "contact_attempted", action: "request_status", on: "2026-11-06" });
    s = add(s, { type: "contact_attempted", action: "request_status", on: "2026-11-09" });
    assert.deepEqual(decide(s), { kind: "review", action: "review_escalation" });
  });
  it("blocks external proposals for claims, disputes, pauses, and future invoices", () => {
    assert.deepEqual(decide(start(), { pendingClaim: true }), { kind: "review", action: "verify_claim" });
    assert.deepEqual(decide(add(start(), { type: "dispute_opened", on: "2026-11-03" })), { kind: "review", action: "review_dispute" });
    assert.deepEqual(decide(add(start(), { type: "paused", on: "2026-11-03" })), { kind: "wait", reason: "paused", reviewOn: null });
    assert.deepEqual(decide(start(), { remindersPaused: true }), { kind: "wait", reason: "paused", reviewOn: null });
    assert.deepEqual(decide(start(), { dueDate: "2026-12-10" }), { kind: "wait", reason: "not_due", reviewOn: "2026-12-10" });
  });
  it("does not confuse zero cash due or cancellation with verified settlement", () => {
    assert.deepEqual(decide(start(), { payableNow: 0 }), { kind: "review", action: "review_balance" });
    assert.deepEqual(decide(start(), { settlementUncertain: true, payableNow: 0, settled: true }), { kind: "review", action: "review_balance" });
    assert.deepEqual(decide(start(), { cancelled: true }), { kind: "closed", reason: "cancelled" });
  });
  it("deduplicates events and fails closed on invalid input or crossed invoice identity", () => {
    const e: CaseEvent = { id: "a", evidenceRef: "e", on: "2026-11-01", type: "contact_verified" };
    const s = applyCaseEvent(newCollectionCase(invoice.invoiceId), e);
    assert.equal(applyCaseEvent(s, e), s);
    assert.throws(() => decide(s, { invoiceId: "different" }));
    assert.throws(() => decide(s, { payableNow: NaN }));
    assert.throws(() => add(s, { type: "promise_confirmed", on: "2026-11-02", date: "2026-11-31", amount: 1, cashReceivedAtConfirmation: 0 }));
    assert.throws(() => add(s, { type: "paused", on: "2026-10-31" }));
  });
});
