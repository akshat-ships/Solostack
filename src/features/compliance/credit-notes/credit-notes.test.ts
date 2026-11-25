import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeCreditNote, type CreditableInvoice } from "./compute";

// ₹10,000 + 18% IGST
const igstInvoice: CreditableInvoice = { issueDate: "2026-06-10", taxableValue: 10000, cgst: 0, sgst: 0, igst: 1800, total: 11800, credited: 0 };
// ₹10,000 + 9% CGST + 9% SGST
const cgstInvoice: CreditableInvoice = { ...igstInvoice, igst: 0, cgst: 900, sgst: 900 };

const ok = <T,>(r: T | { error: string }): T => {
  if (r && typeof r === "object" && "error" in r) throw new Error((r as { error: string }).error);
  return r as T;
};

describe("credit note amounts", () => {
  it("partial credit adds GST at the invoice's rate (IGST)", () => {
    const c = ok(computeCreditNote(igstInvoice, { mode: "partial", taxableAmount: 2000 }, "2026-11-25"));
    assert.equal(c.gstAdjusted, true);
    assert.equal(c.taxable, 2000);
    assert.equal(c.igst, 360);
    assert.equal(c.total, 2360);
    assert.equal(c.remainingAfter, 9440);
    assert.equal(c.financialYear, "2026-27");
  });
  it("keeps the CGST/SGST split", () => {
    const c = ok(computeCreditNote(cgstInvoice, { mode: "partial", taxableAmount: 1000 }, "2026-11-25"));
    assert.equal(c.cgst, 90);
    assert.equal(c.sgst, 90);
    assert.equal(c.total, 1180);
  });
  it("full credit takes what is left", () => {
    const c = ok(computeCreditNote({ ...igstInvoice, credited: 2360 }, { mode: "full" }, "2026-11-25"));
    assert.equal(c.total, 9440);
    assert.equal(c.igst, 1440);
    assert.equal(c.remainingAfter, 0);
  });
  it("after 30 Nov of the next FY, it's a financial credit note (no GST)", () => {
    const old = { ...igstInvoice, issueDate: "2025-12-01" }; // FY 2025-26 → cut-off 2026-11-30
    assert.equal(ok(computeCreditNote(old, { mode: "partial", taxableAmount: 1000 }, "2026-11-30")).gstAdjusted, true);
    const late = ok(computeCreditNote(old, { mode: "partial", taxableAmount: 1000 }, "2026-12-01"));
    assert.equal(late.gstAdjusted, false);
    assert.equal(late.financialReason, "deadline_passed");
    assert.equal(late.tax, 0);
    assert.equal(late.total, 1000);
  });
  it("no-GST invoice gives a plain credit note", () => {
    const c = ok(computeCreditNote({ ...igstInvoice, igst: 0, total: 10000 }, { mode: "partial", taxableAmount: 500 }, "2026-11-25"));
    assert.equal(c.gstAdjusted, false);
    assert.equal(c.financialReason, "no_gst_on_invoice");
    assert.equal(c.total, 500);
  });
  it("refuses to credit more than is left", () => {
    const r = computeCreditNote({ ...igstInvoice, credited: 11000 }, { mode: "partial", taxableAmount: 1000 }, "2026-11-25");
    assert.ok("error" in r);
    assert.ok("error" in computeCreditNote({ ...igstInvoice, credited: 11800 }, { mode: "full" }, "2026-11-25"));
  });
});
