import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gstinCheckDigit, hasValidGstinChecksum } from "./gstin";
import { checkInvoiceCompliance, type InvoiceCheckInput } from "./invoice-check";
import { upcomingGstReturns } from "@/features/compliance/rules";

describe("GSTIN check digit", () => {
  it("accepts a known-valid GSTIN and rejects a one-character typo", () => {
    // Widely published sample GSTIN.
    assert.equal(gstinCheckDigit("27AAPFU0939F1Z"), "V");
    assert.equal(hasValidGstinChecksum("27AAPFU0939F1ZV"), true);
    assert.equal(hasValidGstinChecksum("27AAPFU0939F1ZW"), false);
    assert.equal(hasValidGstinChecksum("27AAPFU0938F1ZV"), false);
  });
});

const base = (): InvoiceCheckInput => ({
  invoice: {
    number: "INV-0042", issueDate: "2026-11-20", dueDate: "2026-12-05", taxMode: "igst", classification: "b2b",
    hsnSac: "998314", sellerStateCode: "23", clientStateCode: "27", isExport: false, taxTotal: 1800, total: 11800, duplicateNumber: false,
  },
  seller: { gstRegistered: true, gstin: "23AAPFU0939F1Z" + "", stateCode: "23", lutNumber: null, udyamNumber: null, udyamCategory: null },
  client: { exists: true, gstRegistered: true, gstin: "27AAPFU0939F1ZV", stateCode: "27", isForeign: false, hasAddress: true },
  today: "2026-11-25",
});
// Build a seller GSTIN with a correct check digit for state 23.
const sellerFirst14 = "23AAPFU0939F1Z";
const okInput = (): InvoiceCheckInput => {
  const b = base();
  b.seller.gstin = sellerFirst14 + gstinCheckDigit(sellerFirst14);
  return b;
};
const codes = (i: InvoiceCheckInput) => checkInvoiceCompliance(i).map((x) => x.code);

describe("invoice compliance check", () => {
  it("a correct inter-state B2B invoice has no issues", () => {
    assert.deepEqual(codes(okInput()), []);
  });
  it("flags CGST+SGST on an inter-state supply and IGST on intra-state", () => {
    const a = okInput(); a.invoice.taxMode = "cgst_sgst";
    assert.ok(codes(a).includes("wrong_tax_inter"));
    const b = okInput(); b.invoice.clientStateCode = "23"; b.client.stateCode = "23"; b.client.gstin = null;
    assert.ok(codes(b).includes("wrong_tax_intra"));
  });
  it("flags a client GSTIN typo and a missing SAC on B2B", () => {
    const a = okInput(); a.client.gstin = "27AAPFU0939F1ZW"; a.invoice.hsnSac = null;
    const c = codes(a);
    assert.ok(c.includes("client_gstin_checksum"));
    assert.ok(c.includes("sac_missing"));
  });
  it("flags GST charged by an unregistered seller, long serials and duplicates", () => {
    const a = okInput(); a.seller.gstRegistered = false; a.invoice.number = "INVOICE-2026-27-00042"; a.invoice.duplicateNumber = true;
    const c = codes(a);
    assert.ok(c.includes("unregistered_charging_gst"));
    assert.ok(c.includes("serial_format"));
    assert.ok(c.includes("serial_duplicate"));
  });
  it("flags a zero-rated export without an LUT", () => {
    const a = okInput(); a.invoice.isExport = true; a.invoice.taxMode = "non_gst"; a.invoice.taxTotal = 0; a.client.isForeign = true;
    assert.ok(codes(a).includes("export_no_lut"));
    a.seller.lutNumber = "AD230000000000X";
    assert.ok(!codes(a).includes("export_no_lut"));
  });
});

describe("GST return dates", () => {
  it("monthly: GSTR-1 on the 11th, GSTR-3B on the 20th", () => {
    const r = upcomingGstReturns({ asOf: "2026-11-25", frequency: "monthly", stateCode: "27" });
    assert.deepEqual(r.slice(0, 2).map((x) => [x.form, x.dueDate, x.period]), [
      ["GSTR-1", "2026-12-11", "Nov 2026"],
      ["GSTR-3B", "2026-12-20", "Nov 2026"],
    ]);
  });
  it("QRMP: 13th and 22nd/24th by state category", () => {
    const mh = upcomingGstReturns({ asOf: "2026-11-25", frequency: "quarterly", stateCode: "27" });
    assert.deepEqual(mh.slice(0, 2).map((x) => [x.form, x.dueDate]), [["GSTR-1", "2027-01-13"], ["GSTR-3B", "2027-01-22"]]);
    const dl = upcomingGstReturns({ asOf: "2026-11-25", frequency: "quarterly", stateCode: "07" });
    assert.equal(dl[1].dueDate, "2027-01-24");
    assert.equal(dl[0].period, "Oct–Dec 2026");
  });
});

describe("unregistered client address (Rule 46 proviso)", () => {
  const b2c = (taxable: number, hasAddress: boolean) => {
    const i = okInput();
    i.invoice.classification = "b2c";
    i.invoice.taxTotal = Math.round(taxable * 0.18);
    i.invoice.total = taxable + i.invoice.taxTotal;
    i.client = { exists: true, gstRegistered: false, gstin: null, stateCode: "27", isForeign: false, hasAddress };
    return i;
  };
  it("asks for the address at ₹50,000 taxable or more", () => {
    assert.ok(codes(b2c(50_000, false)).includes("client_address_b2c"));
  });
  it("doesn't below ₹50,000, or when the address is there", () => {
    assert.ok(!codes(b2c(49_999, false)).includes("client_address_b2c"));
    assert.ok(!codes(b2c(80_000, true)).includes("client_address_b2c"));
  });
});
