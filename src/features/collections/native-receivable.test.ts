import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyCaseEvent, decideCollection, decideReceivable, newCollectionCase } from "./case-policy";
import { nativeInvoiceObservation, observeNativeReceivable } from "./native-receivable";
import { projectReviewItem, recordReviewIntent, buildReviewQueue } from "./review-queue";

const input = {
  organizationId: "org-a", caseInvoiceId: "inv-a", pendingClaim: false,
  invoice: { id: "inv-a", client_id: "payer-a", currency: "INR", due_date: "2026-11-01", status: "sent", total_amount: 1000, payment_amount: 0, tds_applicable: false, tds_expected_amount: 0, tds_deducted_amount: 0, credited_amount: 0, reminders_paused: false },
  client: { reminders_paused: false }, seller: { invoice_send_reminders: true },
};
const state = applyCaseEvent(newCollectionCase("inv-a"), { id: "evt-a", on: "2026-12-01", type: "contact_verified", evidenceRef: "fixture" });
const today = "2026-12-05";

describe("native receivable compatibility", () => {
  it("preserves the exact legacy observation, decision and existing receipt fingerprint", () => {
    const receivable = observeNativeReceivable(input);
    const observation = nativeInvoiceObservation(receivable);
    assert.deepEqual(observation, { invoiceId: "inv-a", dueDate: "2026-11-01", payableNow: 1000, cashReceived: 0, settled: false, settlementUncertain: false, cancelled: false, pendingClaim: false, remindersPaused: false });
    const { invoiceId, ...fields } = state;
    assert.deepEqual(decideReceivable({ ...fields, caseId: invoiceId }, receivable.observation, today), decideCollection(state, observation, today));
    const snapshot = { state, observation, revision: 1, today, organizationId: receivable.organizationId, clientId: receivable.payerId, currency: receivable.currency };
    const legacyKey = "d37fe2dfc256ffe45632b93bfcdb60c785b0df5c4bf0ab2b2ee906f0cd54f22b";
    assert.equal(projectReviewItem(snapshot)?.key, legacyKey);
    assert.deepEqual(buildReviewQueue([snapshot], "org-a", [recordReviewIntent(legacyKey, snapshot, "declined")]), []);
  });
  it("preserves native cash, withholding and credit treatment without trusting the paid flag", () => {
    const receivable = observeNativeReceivable({ ...input, invoice: { ...input.invoice, status: "paid", payment_amount: 200, credited_amount: 100, tds_applicable: true, tds_expected_amount: 100, tds_deducted_amount: 20 } });
    const observation = nativeInvoiceObservation(receivable);
    assert.equal(observation.cashReceived, 200);
    assert.equal(observation.payableNow, 610);
    assert.equal(observation.settlementUncertain, true);
    assert.deepEqual(decideCollection(state, observation, today), { kind: "review", action: "review_balance" });
  });
  it("preserves missing contact preferences, pending claims, currency fallback and eligibility", () => {
    for (const patch of [{ client: null }, { seller: null }, { seller: { invoice_send_reminders: false } }, { client: { reminders_paused: true } }]) {
      assert.equal(observeNativeReceivable({ ...input, ...patch }).observation.remindersPaused, true);
    }
    const claim = observeNativeReceivable({ ...input, pendingClaim: true, invoice: { ...input.invoice, currency: "" } });
    assert.equal(claim.currency, "INR");
    assert.deepEqual(decideCollection(state, nativeInvoiceObservation(claim), today), { kind: "review", action: "verify_claim" });
    assert.throws(() => observeNativeReceivable({ ...input, caseInvoiceId: "other" }));
    assert.throws(() => observeNativeReceivable({ ...input, invoice: { ...input.invoice, status: "draft" } }));
    assert.throws(() => observeNativeReceivable({ ...input, invoice: { ...input.invoice, due_date: null } }));
  });
});
