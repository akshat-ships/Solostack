import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeInvoiceTds } from "./tds-snapshot";

const client = { tdsApplicable: true, tdsKind: "professional" as const, tdsRateOverride: null };
const base = { client, isForeign: false, currency: "INR", issueDate: "2026-11-20", taxableValue: 100000, total: 118000 };

describe("invoice TDS snapshot", () => {
  it("10% on the pre-GST value for a professional-fee client", () => {
    const t = computeInvoiceTds(base);
    assert.equal(t.tds_applicable, true);
    assert.equal(t.tds_rate_pct, 10);
    assert.equal(t.tds_expected_amount, 10000);
    assert.match(t.tds_section ?? "", /393/);
  });
  it("2% for technical services", () => {
    const t = computeInvoiceTds({ ...base, client: { ...client, tdsKind: "technical" } });
    assert.equal(t.tds_expected_amount, 2000);
  });
  it("uses the client's override rate", () => {
    const t = computeInvoiceTds({ ...base, client: { ...client, tdsRateOverride: 5 } });
    assert.equal(t.tds_expected_amount, 5000);
  });
  it("off when the client doesn't deduct TDS", () => {
    assert.equal(computeInvoiceTds({ ...base, client: { ...client, tdsApplicable: false } }).tds_applicable, false);
  });
  it("per-invoice toggle overrides the client setting both ways", () => {
    assert.equal(computeInvoiceTds({ ...base, invoiceToggle: false }).tds_applicable, false);
    assert.equal(
      computeInvoiceTds({ ...base, client: { ...client, tdsApplicable: false }, invoiceToggle: true }).tds_applicable,
      true,
    );
  });
  it("never for export / non-INR invoices or without a client", () => {
    assert.equal(computeInvoiceTds({ ...base, isForeign: true }).tds_applicable, false);
    assert.equal(computeInvoiceTds({ ...base, currency: "USD" }).tds_applicable, false);
    assert.equal(computeInvoiceTds({ ...base, client: null }).tds_applicable, false);
  });
  it("uses 194J for an FY 2025-26 invoice", () => {
    assert.match(computeInvoiceTds({ ...base, issueDate: "2026-02-10" }).tds_section ?? "", /194J/);
  });
});
