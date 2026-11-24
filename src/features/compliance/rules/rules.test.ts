import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bankRateOn,
  checkDocumentSerial,
  creditNoteDeadline,
  estimateTds,
  financialYearOf,
  isValidUdyamNumber,
  msmeInterest,
  msmeTerms,
  SOURCES,
  TDS_RULES,
  tdsRuleFor,
} from "./index";

// Expected values below are worked out by hand, not by re-running the code.

describe("financial year", () => {
  it("switches on 1 April", () => {
    assert.equal(financialYearOf("2026-03-31"), "2025-26");
    assert.equal(financialYearOf("2026-04-01"), "2026-27");
    assert.equal(financialYearOf("2026-11-25"), "2026-27");
  });
  it("rejects non-dates", () => {
    assert.throws(() => financialYearOf("25/11/2026"));
  });
});

describe("TDS rules", () => {
  it("uses the 2025 Act section from 1 April 2026, with the old number as a hint", () => {
    const rule = tdsRuleFor("professional", "2026-11-25");
    assert.ok(rule);
    assert.match(rule.section, /^393\(1\)/);
    assert.equal(rule.legacySection, "194J(b)");
    assert.equal(rule.ratePct, 10);
    assert.equal(rule.disputed, true, "threshold is disputed between sources");
  });
  it("keeps 194J for invoices dated before 1 April 2026", () => {
    assert.equal(tdsRuleFor("professional", "2026-03-31")?.section, "194J(b)");
    assert.equal(tdsRuleFor("technical", "2026-03-31")?.ratePct, 2);
  });
  it("has no rule before the first dated entry", () => {
    assert.equal(tdsRuleFor("professional", "2025-03-31"), null);
  });
  it("estimates TDS on the value before GST and the net receivable", () => {
    // ₹1,00,000 fee + ₹18,000 GST: TDS 10% of 1,00,000 = 10,000; net 1,08,000.
    const e = estimateTds({ kind: "professional", date: "2026-11-25", taxableValue: 100000, invoiceTotal: 118000 });
    assert.ok(e);
    assert.equal(e.tdsAmount, 10000);
    assert.equal(e.netReceivable, 108000);
    assert.equal(e.isEstimate, true);
    assert.match(e.sectionLabel, /formerly 194J\(b\)/);
  });
  it("honours a client-supplied rate (lower-deduction certificate)", () => {
    const e = estimateTds({ kind: "professional", date: "2026-11-25", taxableValue: 50000, invoiceTotal: 59000, ratePctOverride: 2 });
    assert.equal(e?.tdsAmount, 1000);
    assert.equal(e?.netReceivable, 58000);
  });
  it("rounds TDS to the rupee", () => {
    // 2% of 12,345.67 = 246.9134 → 247.
    const e = estimateTds({ kind: "technical", date: "2026-11-25", taxableValue: 12345.67, invoiceTotal: 14567.89 });
    assert.equal(e?.tdsAmount, 247);
    assert.equal(e?.netReceivable, 14320.89);
  });
  it("never has two rules in effect on the same day", () => {
    for (const kind of ["professional", "technical"] as const) {
      for (const day of ["2025-04-01", "2026-03-31", "2026-04-01", "2030-01-01"]) {
        const hits = TDS_RULES.filter(
          (r) => r.kind === kind && day >= r.effectiveFrom && (r.effectiveTo === null || day <= r.effectiveTo),
        );
        assert.equal(hits.length, 1, `${kind} on ${day}`);
      }
    }
  });
});

describe("MSME protection", () => {
  it("caps an agreed period at 45 days", () => {
    const t = msmeTerms({ acceptanceDate: "2026-11-01", agreedDays: 60 });
    assert.equal(t.appliedDays, 45);
    assert.equal(t.capped, true);
    assert.equal(t.dueDate, "2026-12-16");
  });
  it("uses 15 days when nothing was agreed in writing", () => {
    const t = msmeTerms({ acceptanceDate: "2026-11-01", agreedDays: null });
    assert.equal(t.appliedDays, 15);
    assert.equal(t.dueDate, "2026-11-16");
  });
  it("tracks the RBI bank rate by date", () => {
    assert.equal(bankRateOn("2026-10-06"), 5.5);
    assert.equal(bankRateOn("2026-10-07"), 5.75);
  });
  it("compounds monthly at 3x the bank rate", () => {
    // Due 31 Oct, appointed day 1 Nov, bank rate 5.75% → 17.25% p.a., 1.4375%/month.
    // To 31 Dec = 2 whole months: 1,00,000 × (1.014375² − 1) = 2,895.66.
    const i = msmeInterest(100000, "2026-10-31", "2026-12-31");
    assert.ok(i);
    assert.equal(i.appointedDay, "2026-11-01");
    assert.equal(i.annualRatePct, 17.25);
    assert.equal(i.interest, 2895.66);
    assert.equal(i.totalDue, 102895.66);
  });
  it("adds simple interest for leftover days", () => {
    // 1 month (1 Nov → 1 Dec) then 10 days at 17.25%/365:
    // 1,00,000 × 1.014375 × (1 + 0.1725 × 10/365) − 1,00,000 = 1,916.90.
    const i = msmeInterest(100000, "2026-10-31", "2026-12-10");
    assert.equal(i?.interest, 1916.9);
  });
  it("uses the rate in force on the appointed day", () => {
    // Appointed day 1 Oct 2026 → bank rate 5.50% → 16.5% p.a.
    assert.equal(msmeInterest(50000, "2026-09-30", "2026-12-01")?.annualRatePct, 16.5);
  });
  it("charges nothing when not late", () => {
    assert.equal(msmeInterest(100000, "2026-12-31", "2026-12-31"), null);
    assert.equal(msmeInterest(0, "2026-10-31", "2026-12-31"), null);
  });
  it("validates Udyam numbers", () => {
    assert.equal(isValidUdyamNumber("UDYAM-MP-23-0012345"), true);
    assert.equal(isValidUdyamNumber("udyam-mp-23-0012345"), true);
    assert.equal(isValidUdyamNumber("UDYAM-MP-23-12345"), false);
  });
});

describe("GST documents", () => {
  it("allows serials up to 16 characters of letters, digits, - and /", () => {
    assert.equal(checkDocumentSerial("INV-2026-27/0001").ok, true); // exactly 16
    assert.equal(checkDocumentSerial("INV-2026-27/00001").ok, false); // 17
    assert.equal(checkDocumentSerial("INV 0001").ok, false); // space
    assert.equal(checkDocumentSerial("").ok, false);
  });
  it("gives 30 November after the invoice's financial year as the credit-note deadline", () => {
    assert.equal(creditNoteDeadline("2026-11-25").reportBy, "2027-11-30");
    assert.equal(creditNoteDeadline("2026-02-01").reportBy, "2026-11-30");
    assert.equal(creditNoteDeadline("2026-02-01").disputed, true);
  });
});

describe("sources", () => {
  it("every rule cites a known source", () => {
    for (const r of TDS_RULES) for (const s of r.sources) assert.ok(s in SOURCES, `${s} missing`);
  });
});
