import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { CollectionCaseEventRow, CollectionCaseRow } from "@/lib/supabase/types";
import { replayCase } from "./case-replay";
import { decideCollection } from "./case-policy";

const caseRow: CollectionCaseRow = { invoice_id: "invoice-a", organization_id: "org-a", revision: 2, created_at: "2026-12-01T00:00:00Z" };
const event = (revision: number, patch: Partial<CollectionCaseEventRow> = {}): CollectionCaseEventRow => ({
  invoice_id: caseRow.invoice_id, revision, id: `event-${revision}`, actor_id: "operator-a", occurred_on: "2026-12-01", evidence_ref: "manual attestation", kind: "contact_verified", blocker: null, action: null, promise_amount: null, promise_date: null, promise_cash_baseline: null, created_at: "2026-12-01T00:00:00Z", ...patch,
});

describe("persisted collection case replay", () => {
  it("reconstructs a verified contact and promise with ledger baseline", () => {
    const state = replayCase(caseRow, [event(1), event(2, { kind: "promise_confirmed", promise_amount: 5000, promise_date: "2026-12-05", promise_cash_baseline: 1000 })]);
    assert.equal(state.contactVerified, true);
    assert.deepEqual(state.promise, { amount: 5000, date: "2026-12-05", cashReceivedAtConfirmation: 1000 });
    assert.deepEqual(decideCollection(state, { invoiceId: "invoice-a", dueDate: "2026-11-01", payableNow: 5000, cashReceived: 1000, settled: false, cancelled: false, pendingClaim: false, remindersPaused: false }, "2026-12-05"), { kind: "wait", reason: "promise_pending", reviewOn: "2026-12-06" });
  });
  it("rejects truncated, stale, out-of-order and mixed-invoice histories", () => {
    assert.throws(() => replayCase(caseRow, [event(1)]));
    assert.throws(() => replayCase(caseRow, [event(2), event(1)]));
    assert.throws(() => replayCase(caseRow, [event(1), event(2, { invoice_id: "invoice-b" })]));
    assert.throws(() => replayCase(caseRow, [event(1), event(2, { id: "event-1" })]));
  });
  it("rejects invalid persisted event payloads", () => {
    assert.throws(() => replayCase(caseRow, [event(1), event(2, { kind: "unknown" })]));
    assert.throws(() => replayCase(caseRow, [event(1), event(2, { kind: "blocker_confirmed", blocker: "unknown-blocker" })]));
    assert.throws(() => replayCase(caseRow, [event(1), event(2, { kind: "promise_confirmed", promise_amount: 100 })]));
    assert.throws(() => replayCase(caseRow, [event(1), event(2, { kind: "contact_attempted", action: "review_escalation" })]));
  });
});
