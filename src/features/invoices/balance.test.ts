import assert from "node:assert/strict";
import test from "node:test";
import { cashToCome, isLate, matchesFilter } from "./balance";
import type { InvoiceRecord } from "./server";

const invoice = (over: Partial<InvoiceRecord>) =>
  ({
    status: "sent",
    dueDate: "2026-12-10",
    totalAmount: 100,
    paymentAmount: null,
    tdsApplicable: false,
    tdsExpectedAmount: 0,
    tdsDeductedAmount: 0,
    creditedAmount: 0,
    fxRateToInr: 1,
    ...over,
  }) as InvoiceRecord;

test("cash to come leaves out drafts, cancelled and paid invoices", () => {
  const list = [
    invoice({}),
    invoice({ status: "partially_paid", paymentAmount: 60 }),
    invoice({ status: "sent", fxRateToInr: 80 }),
    invoice({ status: "draft" }),
    invoice({ status: "cancelled" }),
    invoice({ status: "paid" }),
  ];
  assert.equal(cashToCome(list), 100 + 40 + 8000);
});

test("tax the client will deduct isn't counted as cash to come", () => {
  assert.equal(cashToCome([invoice({ tdsApplicable: true, tdsExpectedAmount: 10 })]), 90);
});

test("an invoice is late only after its due date, and only while money is owed", () => {
  assert.equal(isLate(invoice({}), "2026-12-10"), false);
  assert.equal(isLate(invoice({}), "2026-12-11"), true);
  assert.equal(matchesFilter(invoice({ status: "paid" }), "late", "2026-12-11"), false);
  assert.equal(matchesFilter(invoice({ status: "draft" }), "late", "2026-12-11"), false);
});
