import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeInvoiceMsme, sellerHasMsmeProtection } from "./snapshot";
import { computeMsmeClaim } from "./claim";
import { buildDemandNotice } from "./notice";
import { msmeInterest } from "@/features/compliance/rules";

const seller = { udyamNumber: "UDYAM-MP-23-0012345", udyamCategory: "micro" as const };

describe("MSME snapshot", () => {
  it("applies for a micro enterprise billing an Indian client", () => {
    const s = computeInvoiceMsme({ seller, clientIsForeign: false, hasClient: true, issueDate: "2026-11-01", dueDate: "2026-11-30" });
    assert.equal(s.msme_applicable, true);
    assert.equal(s.msme_due_date, "2026-11-30");
    assert.equal(s.capped, false);
  });
  it("caps a 60-day term at 45 days", () => {
    const s = computeInvoiceMsme({ seller, clientIsForeign: false, hasClient: true, issueDate: "2026-10-01", dueDate: "2026-11-30" });
    assert.equal(s.capped, true);
    assert.equal(s.msme_due_date, "2026-11-15");
  });
  it("does not apply to medium enterprises, foreign clients or a bad Udyam", () => {
    assert.equal(sellerHasMsmeProtection({ ...seller, udyamCategory: "medium" }), false);
    assert.equal(sellerHasMsmeProtection({ udyamNumber: "UDYAM-12", udyamCategory: "micro" }), false);
    assert.equal(computeInvoiceMsme({ seller, clientIsForeign: true, hasClient: true, issueDate: "2026-11-01", dueDate: "2026-11-15" }).msme_applicable, false);
    assert.equal(computeInvoiceMsme({ seller, clientIsForeign: false, hasClient: false, issueDate: "2026-11-01", dueDate: "2026-11-15" }).msme_applicable, false);
  });
});

describe("MSME interest claim", () => {
  it("matches the rules engine for a fully unpaid invoice", () => {
    const c = computeMsmeClaim({ msmeDueDate: "2026-09-01", asOf: "2026-11-25", payments: [], balance: 100000 });
    const direct = msmeInterest(100000, "2026-09-01", "2026-11-25");
    assert.equal(c.interest, direct?.interest);
    assert.equal(c.totalClaim, 100000 + (direct?.interest ?? 0));
    assert.equal(c.lines.length, 1);
  });
  it("adds interest on a late part-payment and ignores on-time ones", () => {
    const c = computeMsmeClaim({
      msmeDueDate: "2026-09-01",
      asOf: "2026-11-25",
      payments: [
        { amount: 20000, paidOn: "2026-08-20" },
        { amount: 30000, paidOn: "2026-10-01" },
      ],
      balance: 50000,
    });
    assert.equal(c.lines.length, 2);
    assert.equal(c.lines[0].kind, "late_payment");
    assert.equal(c.lines[0].interest, msmeInterest(30000, "2026-09-01", "2026-10-01")?.interest);
    assert.ok(c.interest > c.lines[1].interest);
  });
  it("no claim before the due date", () => {
    const c = computeMsmeClaim({ msmeDueDate: "2026-12-01", asOf: "2026-11-25", payments: [], balance: 1000 });
    assert.equal(c.interest, 0);
    assert.equal(c.daysOverdue, 0);
  });
});

describe("demand notice", () => {
  it("cites the Act, the amounts and a pay-by date", () => {
    const claim = computeMsmeClaim({ msmeDueDate: "2026-09-01", asOf: "2026-11-25", payments: [], balance: 118000 });
    const n = buildDemandNotice({
      asOf: "2026-11-25",
      currency: "INR",
      formatMoney: (a) => `Rs ${a.toFixed(2)}`,
      seller: { name: "Akshat Studio", udyamNumber: seller.udyamNumber },
      client: { name: "Acme Pvt Ltd" },
      invoice: { number: "INV-0042", issueDate: "2026-08-17", total: 118000, received: 0, balance: 118000 },
      claim,
    });
    assert.match(n.subject, /MSMED Act/);
    assert.match(n.body, /section 16/);
    assert.match(n.body, /section 18/);
    assert.match(n.body, /UDYAM-MP-23-0012345/);
    assert.equal(n.payBy, "2026-12-10");
    assert.ok(n.body.includes(`Rs ${claim.totalClaim.toFixed(2)}`));
  });
});
