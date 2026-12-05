import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { measurePilotOutcome, type OutcomeInvoice, type OutcomeLedgerRow, type PilotBaseline } from "./pilot-outcomes";

const baseline: PilotBaseline = { invoice_id: "invoice-a", organization_id: "org-a", enrolled_at: "2026-11-01T00:00:00Z", enrolled_by: "owner-a", currency: "INR", total_amount: 10000, credited_amount: 0, tds_applicable: true, tds_expected_amount: 1000, cash_received: 2000, tds_recorded: 200, prior_payment_ids: ["prior"] };
const row = (id: string, amount: number, tds_amount: number, paid_at: string, created_at = paid_at): OutcomeLedgerRow => ({ id, invoice_id: baseline.invoice_id, amount, tds_amount, paid_at, created_at, currency: "INR" });
const prior = row("prior", 2000, 200, "2026-10-20T00:00:00Z");
const rows = [prior, row("first", 3000, 300, "2026-11-10T00:00:00Z"), row("second", 1500, 0, "2026-11-20T00:00:00Z"), row("backdated", 500, 0, "2026-10-25T00:00:00Z", "2026-11-12T00:00:00Z"), row("tds-only", 0, 100, "2026-11-12T00:00:00Z")];
const invoice: OutcomeInvoice = { id: baseline.invoice_id, currency: "INR", status: "partially_paid", total_amount: 10000, credited_amount: 0, payment_amount: 7000, tds_deducted_amount: 600, tds_applicable: true, tds_expected_amount: 1000 };
const asOf = "2026-12-11T00:00:00Z";

describe("prospective pilot outcome measurement", () => {
  it("freezes the net cash denominator and excludes prior, backdated and TDS-only entries", () => {
    assert.deepEqual(measurePilotOutcome(baseline, invoice, rows, asOf), { status: "measured", currency: "INR", initialCash: 7000, postEnrolmentCash: 4500, windows: [{ days: 14, mature: true, cash: 3000 }, { days: 30, mature: true, cash: 4500 }, { days: 60, mature: false, cash: null }] });
  });
  it("never backfills legacy case baselines or claims a paid flag as cash", () => {
    assert.deepEqual(measurePilotOutcome(null, invoice, rows, asOf), { status: "unavailable", reason: "no_baseline", currency: "INR", initialCash: null });
    assert.equal(measurePilotOutcome(baseline, { ...invoice, status: "paid" }, rows, asOf).status, "unavailable");
  });
  it("does not treat credits, cancellation, or potential refunds as cash", () => {
    const credited = measurePilotOutcome(baseline, { ...invoice, credited_amount: 6000 }, rows, asOf);
    assert.equal(credited.status, "measured");
    if (credited.status === "measured") assert.equal(credited.postEnrolmentCash, 1400);
    assert.deepEqual(measurePilotOutcome(baseline, { ...invoice, status: "cancelled" }, rows, asOf), { status: "unavailable", reason: "cancelled", currency: "INR", initialCash: 7000 });
    const creditOnly = measurePilotOutcome(baseline, { ...invoice, credited_amount: 5000, payment_amount: 2000, tds_deducted_amount: 200 }, [prior], asOf);
    assert.equal(creditOnly.status, "measured");
    if (creditOnly.status === "measured") assert.equal(creditOnly.postEnrolmentCash, 0);
  });
  it("refuses incomplete, duplicate, wrong-currency, and unreconciled ledger snapshots", () => {
    for (const bad of [rows.slice(1), [...rows, rows[1]!], rows.map((r, i) => i === 1 ? { ...r, currency: "USD" } : r), rows.map((r, i) => i === 0 ? { ...r, amount: 1000 } : r)]) {
      assert.equal(measurePilotOutcome(baseline, invoice, bad, asOf).status, "unavailable");
    }
    assert.equal(measurePilotOutcome(baseline, { ...invoice, payment_amount: 10000 }, rows, asOf).status, "unavailable");
  });
  it("caps cash at the initial collectible amount and does not complete windows prematurely", () => {
    const b = { ...baseline, total_amount: 3000, tds_applicable: false, tds_expected_amount: 0, tds_recorded: 0 };
    const p = { ...prior, tds_amount: 0 };
    const extra = row("extra", 3000, 0, "2026-11-05T00:00:00Z");
    const result = measurePilotOutcome(b, { ...invoice, total_amount: 3000, payment_amount: 5000, tds_applicable: false, tds_expected_amount: 0, tds_deducted_amount: 0, status: "paid" }, [p, extra], "2026-11-06T00:00:00Z");
    assert.equal(result.status, "measured");
    if (result.status === "measured") {
      assert.equal(result.postEnrolmentCash, 1000);
      assert.ok(result.windows.every((w) => !w.mature && w.cash === null));
    }
  });
});
