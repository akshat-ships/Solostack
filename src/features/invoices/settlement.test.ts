import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeSettlement, inferTdsForOnlinePayment } from "./settlement";

// ₹1,00,000 fee + 18% GST = ₹1,18,000; TDS 10% on the fee = ₹10,000.
const TDS_INVOICE = { total: 118000, tdsApplicable: true, tdsExpected: 10000 };

describe("settlement", () => {
  it("asks for the net amount when the client deducts TDS", () => {
    const s = computeSettlement({ ...TDS_INVOICE, payments: [] });
    assert.equal(s.payableNow, 108000);
    assert.equal(s.tdsOutstanding, 10000);
    assert.equal(s.status, "unpaid");
  });

  it("settles when net cash + TDS cover the total", () => {
    const s = computeSettlement({ ...TDS_INVOICE, payments: [{ amount: 108000, tdsAmount: 10000 }] });
    assert.equal(s.settled, true);
    assert.equal(s.status, "paid");
    assert.equal(s.payableNow, 0);
  });

  it("does NOT settle on the net cash alone (TDS not yet recorded)", () => {
    const s = computeSettlement({ ...TDS_INVOICE, payments: [{ amount: 108000, tdsAmount: 0 }] });
    assert.equal(s.settled, false);
    assert.equal(s.status, "partially_paid");
    assert.equal(s.balance, 10000);
    assert.equal(s.tdsOutstanding, 10000);
    assert.equal(s.payableNow, 0, "nothing more to pay in cash; TDS is pending");
  });

  it("handles part-payments: payable is the rest of the net", () => {
    const s = computeSettlement({ ...TDS_INVOICE, payments: [{ amount: 50000, tdsAmount: 0 }] });
    assert.equal(s.balance, 68000);
    assert.equal(s.payableNow, 58000);
  });

  it("without TDS, payable is the full balance", () => {
    const s = computeSettlement({ total: 118000, tdsApplicable: false, tdsExpected: 0, payments: [{ amount: 18000, tdsAmount: 0 }] });
    assert.equal(s.payableNow, 100000);
    assert.equal(s.tdsOutstanding, 0);
  });

  it("caps outstanding TDS at the balance", () => {
    // Client paid more cash than the net (didn't deduct): only ₹2,000 left.
    const s = computeSettlement({ ...TDS_INVOICE, payments: [{ amount: 116000, tdsAmount: 0 }] });
    assert.equal(s.balance, 2000);
    assert.equal(s.tdsOutstanding, 2000);
    assert.equal(s.payableNow, 0);
  });

  it("tolerates paisa rounding from the gateway", () => {
    const s = computeSettlement({ total: 1180.01, tdsApplicable: false, tdsExpected: 0, payments: [{ amount: 1180, tdsAmount: 0 }] });
    assert.equal(s.settled, true);
  });

  it("treats a ₹1 payment on a ₹1,18,000 invoice as a part-payment, not paid", () => {
    const s = computeSettlement({ total: 118000, tdsApplicable: false, tdsExpected: 0, payments: [{ amount: 1, tdsAmount: 0 }] });
    assert.equal(s.status, "partially_paid");
    assert.equal(s.balance, 117999);
  });
});

describe("TDS inferred from an online payment", () => {
  it("records outstanding TDS when the client pays the full net", () => {
    const before = computeSettlement({ ...TDS_INVOICE, payments: [] });
    assert.equal(inferTdsForOnlinePayment(before, 108000), 10000);
  });
  it("records no TDS on a part-payment", () => {
    const before = computeSettlement({ ...TDS_INVOICE, payments: [] });
    assert.equal(inferTdsForOnlinePayment(before, 50000), 0);
  });
  it("records no TDS when none is expected", () => {
    const before = computeSettlement({ total: 118000, tdsApplicable: false, tdsExpected: 0, payments: [] });
    assert.equal(inferTdsForOnlinePayment(before, 118000), 0);
  });
});

describe("settlement with credit notes", () => {
  it("a credit note reduces what is owed and TDS pro rata", () => {
    // Credit ₹59,000 (half) of a ₹1,18,000 TDS invoice.
    const s = computeSettlement({ ...TDS_INVOICE, credited: 59000, payments: [] });
    assert.equal(s.total, 59000);
    assert.equal(s.tdsOutstanding, 5000);
    assert.equal(s.payableNow, 54000);
  });
  it("a full credit settles an unpaid invoice", () => {
    const s = computeSettlement({ total: 1180, tdsApplicable: false, tdsExpected: 0, credited: 1180, payments: [] });
    assert.equal(s.settled, true);
    assert.equal(s.refundDue, 0);
  });
  it("credit after full payment shows a refund due", () => {
    const s = computeSettlement({ total: 1180, tdsApplicable: false, tdsExpected: 0, credited: 180, payments: [{ amount: 1180, tdsAmount: 0 }] });
    assert.equal(s.settled, true);
    assert.equal(s.refundDue, 180);
  });
});
