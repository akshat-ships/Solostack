import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkClaimAgainstInvoice, claimSchema } from "./validate";

const inv = { issueDate: "2026-11-01", balance: 11800, status: "sent", pendingClaims: 0 };

describe("payment claim validation", () => {
  it("needs a reference for UPI/bank, not for cash", () => {
    assert.equal(claimSchema.safeParse({ amount: 100, paidOn: "2026-11-20", method: "upi" }).success, false);
    assert.equal(claimSchema.safeParse({ amount: 100, paidOn: "2026-11-20", method: "cash" }).success, true);
    const p = claimSchema.safeParse({ amount: "11800", paidOn: "2026-11-20", method: "upi", reference: " 4321 5678 9012 " });
    assert.equal(p.success && p.data.reference, "432156789012");
  });
  it("rejects future dates, overpayment, paid/cancelled invoices and spam", () => {
    assert.match(checkClaimAgainstInvoice({ amount: 100, paidOn: "2026-11-26" }, inv, "2026-11-25")!, /future/);
    assert.match(checkClaimAgainstInvoice({ amount: 20000, paidOn: "2026-11-20" }, inv, "2026-11-25")!, /more than is due/);
    assert.match(checkClaimAgainstInvoice({ amount: 100, paidOn: "2026-11-20" }, { ...inv, balance: 0 }, "2026-11-25")!, /already paid/);
    assert.match(checkClaimAgainstInvoice({ amount: 100, paidOn: "2026-11-20" }, { ...inv, status: "cancelled" }, "2026-11-25")!, /cancelled/);
    assert.match(checkClaimAgainstInvoice({ amount: 100, paidOn: "2026-11-20" }, { ...inv, pendingClaims: 3 }, "2026-11-25")!, /waiting/);
  });
  it("accepts a normal net-of-TDS payment", () => {
    assert.equal(checkClaimAgainstInvoice({ amount: 10800, paidOn: "2026-11-20" }, inv, "2026-11-25"), null);
  });
});
