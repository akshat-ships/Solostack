import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractUtr, parseAmount, parseBankStatement, parseCsv, parseStatementDate } from "./parse";
import { matchCredits, nameScore, type MatchableInvoice } from "./match";

describe("statement parsing", () => {
  it("reads dates, amounts and quoted CSV", () => {
    assert.equal(parseStatementDate("25/11/26"), "2026-11-25");
    assert.equal(parseStatementDate("05-Nov-2026"), "2026-11-05");
    assert.equal(parseStatementDate("5 Nov 2026"), "2026-11-05");
    assert.equal(parseStatementDate("2026-11-05 10:22:01"), "2026-11-05");
    assert.equal(parseStatementDate("31/02/2026"), null);
    assert.equal(parseAmount("1,18,000.00"), 118000);
    assert.equal(parseAmount("500.00 Cr"), 500);
    assert.equal(parseAmount(""), null);
    assert.deepEqual(parseCsv('a,"b, c","d ""q"""\n1,2,3'), [["a", "b, c", 'd "q"'], ["1", "2", "3"]]);
    assert.equal(extractUtr("UPI/CR/432912345678/ACME PVT/HDFC/acme@hdfc"), "432912345678");
    assert.equal(extractUtr("NEFT CR-HDFC0000001-ACME-N329261234567890"), "N329261234567890");
  });

  it("finds the header under an HDFC-style preamble and keeps credits only", () => {
    const csv = [
      "HDFC BANK Ltd.,,,,,,",
      "Account No : 50100123456789,,,,,,",
      ",,,,,,",
      "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
      "01/11/26,UPI-ACME TECHNOLOGIES-acme@icici-432912345678-INV-0042,0000432912345678,01/11/26,,\"1,08,000.00\",\"2,00,000.00\"",
      "02/11/26,POS ZOMATO,000000,02/11/26,450.00,,\"1,99,550.00\"",
      "03/11/26,NEFT CR-ICIC0000104-BLUE ORBIT MEDIA-N307261234567890,N307261234567890,03/11/26,,50000.00,249550.00",
      "03/11/26,NEFT CR-ICIC0000104-BLUE ORBIT MEDIA-N307261234567890,N307261234567890,03/11/26,,50000.00,299550.00",
      "Statement Summary,,,,,,",
    ].join("\n");
    const r = parseBankStatement(csv);
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.equal(r.credits.length, 3);
    assert.equal(r.skippedDebits, 1);
    assert.equal(r.credits[0]!.amount, 108000);
    assert.equal(r.credits[0]!.date, "2026-11-01");
    assert.notEqual(r.credits[1]!.key, r.credits[2]!.key, "identical lines are separate payments");
    assert.equal(r.columns.credit, "Deposit Amt.");
  });

  it("handles Amount + Cr/Dr layouts and rejects files without the columns", () => {
    const r = parseBankStatement("Tran Date,Particulars,Amount,Cr/Dr\n10-11-2026,BY TRANSFER ACME,25000.00,CR\n11-11-2026,ATM,500,DR\n");
    assert.ok(r.ok && r.credits.length === 1 && r.credits[0]!.amount === 25000);
    assert.equal(parseBankStatement("foo,bar\n1,2").ok, false);
  });
});

const inv = (o: Partial<MatchableInvoice>): MatchableInvoice => ({
  id: o.invoiceNumber ?? "i",
  invoiceNumber: "INV-0001",
  clientId: "acme",
  clientNames: ["Rahul Mehta", "Acme Technologies Pvt Ltd"],
  issueDate: "2026-10-01",
  payableNow: 108000,
  balance: 118000,
  ...o,
});
const credit = (o: { amount: number; narration: string; key?: string; date?: string; utr?: string | null }) => ({
  key: o.key ?? `k${o.amount}${o.narration.length}`,
  date: o.date ?? "2026-11-10",
  amount: o.amount,
  narration: o.narration,
  reference: null,
  utr: o.utr ?? null,
});

describe("matching", () => {
  it("scores client names, ignoring generic words", () => {
    assert.ok(nameScore("UPI-ACME TECHNOLOG-acme@icici", ["Acme Technologies Pvt Ltd"]) === 1);
    assert.equal(nameScore("UPI-INDIA SOLUTIONS PVT", ["Acme India Solutions Pvt Ltd"]), 0);
  });

  it("matches by invoice number, client claim, name+amount, combos and amount alone", () => {
    const invoices = [
      inv({ invoiceNumber: "INV-0042" }),
      inv({ invoiceNumber: "INV-0050", clientId: "blue", clientNames: ["Blue Orbit Media"], payableNow: 30000, balance: 30000 }),
      inv({ invoiceNumber: "INV-0051", clientId: "blue", clientNames: ["Blue Orbit Media"], payableNow: 20000, balance: 20000 }),
      inv({ invoiceNumber: "INV-0060", clientId: "zed", clientNames: ["Zed Studio"], payableNow: 7777, balance: 7777 }),
      inv({ invoiceNumber: "INV-0070", clientId: "kite", clientNames: ["Kite Labs"], payableNow: 40000, balance: 40000 }),
    ];
    const out = matchCredits({
      credits: [
        credit({ amount: 108000, narration: "UPI-RAHUL-INV0042" }),
        credit({ amount: 50000, narration: "NEFT CR BLUE ORBIT MEDIA" }),
        credit({ amount: 7777, narration: "IMPS 123" }),
        credit({ amount: 40000, narration: "UPI 9876 556677889900", utr: "556677889900" }),
        credit({ amount: 999, narration: "INTEREST CREDIT" }),
        credit({ amount: 1, narration: "dup", key: "seen" }),
      ],
      invoices,
      claims: [{ claimId: "cl1", invoiceId: "INV-0070", amount: 40000, reference: "556677889900" }],
      importedKeys: new Set(["seen"]),
      recordedRefs: new Set(),
    });
    const s = out.map((m) => (m.status === "matched" ? `${m.confidence}:${m.allocations.map((a) => `${a.invoiceId}=${a.amount}`).join("+")}` : m.status));
    assert.deepEqual(s, [
      "high:INV-0042=108000",
      "medium:INV-0050=30000+INV-0051=20000",
      "medium:INV-0060=7777",
      "high:INV-0070=40000",
      "unmatched",
      "already_recorded",
    ]);
    const claimMatch = out[3]!;
    assert.ok(claimMatch.status === "matched" && claimMatch.claimId === "cl1");
  });

  it("doesn't give one invoice to two credits, and caps at the balance", () => {
    const out = matchCredits({
      credits: [credit({ amount: 118000, narration: "ACME TECHNOLOGIES" }), credit({ amount: 118000, narration: "ACME TECHNOLOGIES", key: "b" })],
      invoices: [inv({})],
      claims: [],
      importedKeys: new Set(),
      recordedRefs: new Set(),
    });
    assert.equal(out[0]!.status, "matched");
    assert.equal(out[1]!.status, "unmatched");
  });

  it("ignores credits dated before the invoice and already-recorded UTRs", () => {
    const out = matchCredits({
      credits: [credit({ amount: 108000, narration: "ACME", date: "2026-09-01" }), credit({ amount: 5, narration: "x", utr: "432912345678" })],
      invoices: [inv({})],
      claims: [],
      importedKeys: new Set(),
      recordedRefs: new Set(["432912345678"]),
    });
    assert.deepEqual(out.map((m) => m.status), ["unmatched", "already_recorded"]);
  });
});
