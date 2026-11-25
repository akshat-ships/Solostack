import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildGstr1, parseReturnPeriod, rateLines, sectionFor, gstDate, type Gstr1Invoice } from "./build";
import { buildXlsx, crc32 } from "./xlsx";

const inv = (o: Partial<Gstr1Invoice>): Gstr1Invoice => ({
  id: "i1", number: "INV-0001", issueDate: "2026-11-05", cancelled: false, isExport: false, taxMode: "igst",
  recipient: { registered: true, gstin: "27AAPFU0939F1ZV", name: "Acme" }, placeOfSupply: "27", sellerStateCode: "23",
  total: 11800, subtotal: 10000, discount: 0, cgst: 0, sgst: 0, igst: 1800, sac: "998314",
  items: [{ amount: 10000, gstRate: 18 }], ...o,
});

describe("GSTR-1 sections", () => {
  it("routes invoices to the right table", () => {
    assert.equal(sectionFor(inv({})), "b2b");
    const unreg = { registered: false, gstin: null, name: "Ravi" };
    assert.equal(sectionFor(inv({ recipient: unreg, total: 150000 })), "b2cl");
    assert.equal(sectionFor(inv({ recipient: unreg, total: 100000 })), "b2cs", "exactly ₹1 lakh is not 'more than'");
    assert.equal(sectionFor(inv({ recipient: unreg, total: 500000, placeOfSupply: "23", taxMode: "cgst_sgst" })), "b2cs", "intra-state is always b2cs");
    assert.equal(sectionFor(inv({ isExport: true })), "exp");
    assert.equal(sectionFor(inv({ taxMode: "non_gst" })), "excluded");
  });

  it("splits a mixed-rate invoice with a discount and keeps totals exact", () => {
    const lines = rateLines(inv({
      subtotal: 3000, discount: 300, igst: 450, total: 3150,
      items: [{ amount: 2000, gstRate: 18 }, { amount: 1000, gstRate: 9 }],
    }));
    assert.equal(lines.length, 2);
    assert.equal(lines.reduce((s, l) => s + l.taxable, 0), 2700);
    assert.equal(Math.round(lines.reduce((s, l) => s + l.igst, 0) * 100) / 100, 450);
    const eighteen = lines.find((l) => l.rate === 18)!;
    assert.equal(eighteen.taxable, 1800);
  });

  it("builds b2b, b2cs (netted by credit note), cdnr, hsn tabs and docs", () => {
    const b2bInv = inv({});
    const small = inv({ id: "i2", number: "INV-0002", recipient: { registered: false, gstin: null, name: "Ravi" }, placeOfSupply: "23", taxMode: "cgst_sgst", igst: 0, cgst: 90, sgst: 90, subtotal: 1000, total: 1180 });
    const cancelled = inv({ id: "i3", number: "INV-0003", cancelled: true });
    const r = buildGstr1({
      periodLabel: "Nov 2026",
      invoices: [b2bInv, small, cancelled],
      originalInvoices: new Map([["i1", b2bInv], ["i2", small]]),
      creditNotes: [
        { number: "CN/2026-27/0001", issueDate: "2026-11-20", cancelled: false, gstAdjusted: true, invoiceId: "i1", taxable: 1000, cgst: 0, sgst: 0, igst: 180, total: 1180 },
        { number: "CN/2026-27/0002", issueDate: "2026-11-21", cancelled: false, gstAdjusted: true, invoiceId: "i2", taxable: 100, cgst: 9, sgst: 9, igst: 0, total: 118 },
        { number: "CN/2026-27/0003", issueDate: "2026-11-22", cancelled: false, gstAdjusted: false, invoiceId: "i1", taxable: 50, cgst: 0, sgst: 0, igst: 0, total: 50 },
      ],
    });
    const sheet = (n: string) => r.sheets.find((s) => s.name === n)!.rows;
    assert.equal(sheet("b2b,sez,de").length, 2);
    assert.deepEqual(sheet("b2b,sez,de")[1].slice(0, 6), ["27AAPFU0939F1ZV", "Acme", "INV-0001", "05-Nov-2026", 11800, "27-Maharashtra"]);
    assert.deepEqual(sheet("b2cs")[1], ["OE", "23-Madhya Pradesh", null, 18, 900, 0, null]);
    assert.equal(sheet("cdnr").length, 2, "only the GST-adjusted B2B credit note");
    assert.equal(sheet("cdnr")[1][11], 1000);
    assert.equal(sheet("hsn(b2b)")[1][6], 9000, "10,000 − 1,000 credited");
    assert.equal(sheet("hsn(b2c)")[1][6], 900);
    assert.deepEqual(sheet("docs")[1], ["Invoices for outward supply", "INV-0001", "INV-0003", 3, 1]);
    assert.deepEqual(sheet("docs")[2], ["Credit Note", "CN/2026-27/0001", "CN/2026-27/0002", 2, 0]);
  });

  it("dates and periods", () => {
    assert.equal(gstDate("2026-11-05"), "05-Nov-2026");
    assert.deepEqual(parseReturnPeriod("2026-11"), { start: "2026-11-01", end: "2026-11-30", label: "Nov 2026" });
    assert.equal(parseReturnPeriod("2026-27-Q3")?.start, "2026-10-01");
    assert.equal(parseReturnPeriod("2026-27-Q4")?.end, "2027-03-31");
    assert.equal(parseReturnPeriod("2026-28-Q1"), null);
  });
});

describe("xlsx writer", () => {
  it("crc32 matches the standard check value", () => {
    assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  });
  it("produces a zip with the workbook parts", () => {
    const bytes = buildXlsx([{ name: "b2b,sez,de", rows: [["A", 1], ["<&>", 2.5]] }]);
    assert.equal(new DataView(bytes.buffer).getUint32(0, true), 0x04034b50);
    const text = new TextDecoder().decode(bytes);
    assert.ok(text.includes("xl/workbook.xml"));
    assert.ok(text.includes('name="b2b,sez,de"'));
    assert.ok(text.includes("&lt;&amp;&gt;"));
  });
});
