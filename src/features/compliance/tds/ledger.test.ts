import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildTdsLedgerCsv, parseFinancialYear, summarizeTdsLedger, type TdsLedgerInvoice } from "./ledger";

const row = (o: Partial<TdsLedgerInvoice>): TdsLedgerInvoice => ({
  id: "i", invoiceNumber: "INV-1", issueDate: "2026-05-01", clientId: "c1", clientName: "Acme",
  clientPan: "AAAPA1234A", total: 118000, taxableValue: 100000, section: "Sec 393(1)", ratePct: 10,
  expected: 10000, deducted: 0, certificateStatus: "pending", certificateRef: null, status: "sent", ...o,
});

describe("TDS ledger", () => {
  it("summarises per client and flags pending certificates", () => {
    const s = summarizeTdsLedger("2026-27", [
      row({ deducted: 10000 }),
      row({ id: "2", deducted: 10000, certificateStatus: "received" }),
      row({ id: "3", clientId: "c2", clientName: "Beta", expected: 2000 }),
    ]);
    assert.equal(s.expected, 22000);
    assert.equal(s.deducted, 20000);
    assert.equal(s.deductedAwaitingCertificate, 10000);
    assert.equal(s.certificatesPending, 1);
    assert.equal(s.clients[0].clientName, "Acme");
    assert.equal(s.clients[0].invoiceCount, 2);
  });
  it("parses FY strings and falls back to the current FY", () => {
    assert.deepEqual(parseFinancialYear("2025-26", "2026-11-25"), { fy: "2025-26", start: "2025-04-01", end: "2026-03-31" });
    assert.equal(parseFinancialYear("garbage", "2026-11-25").fy, "2026-27");
    assert.equal(parseFinancialYear("2025-27", "2026-02-01").fy, "2025-26");
  });
  it("CSV escapes quotes and neutralises formulas", () => {
    const csv = buildTdsLedgerCsv([row({ clientName: '=HYPERLINK("x")' })]);
    assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
    assert.ok(csv.startsWith("﻿Invoice,"));
  });
});
