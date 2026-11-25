import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBarterCsv, summarizeBarter, type BarterEntry } from "./summary";

const e = (o: Partial<BarterEntry>): BarterEntry => ({
  id: "b1", brandName: "Acme", clientId: "c1", receivedOn: "2026-06-01", kind: "product", description: "Phone",
  fairValue: 15000, kept: true, tdsAmount: 0, invoiceId: null, ...o,
});

describe("barter summary", () => {
  it("counts kept value as income and ignores returned items", () => {
    const s = summarizeBarter([e({}), e({ id: "b2", fairValue: 9000, kept: false })], "2026-27");
    assert.equal(s.keptValue, 15000);
    assert.equal(s.returnedValue, 9000);
    assert.equal(s.withoutInvoice, 1);
  });
  it("flags a brand that crosses ₹20,000 in the year (10% TDS expected)", () => {
    const s = summarizeBarter([e({}), e({ id: "b2", fairValue: 6000, invoiceId: "i1" })], "2026-27");
    const acme = s.brands[0];
    assert.equal(acme.keptValue, 21000);
    assert.equal(acme.overThreshold, true);
    assert.equal(acme.expectedTds, 2100);
    assert.equal(s.withoutInvoice, 1);
  });
  it("exactly ₹20,000 is not over the threshold; other years are ignored", () => {
    const s = summarizeBarter([e({ fairValue: 20000 }), e({ id: "b3", receivedOn: "2026-03-31", fairValue: 99999 })], "2026-27");
    assert.equal(s.brands[0].overThreshold, false);
    assert.equal(s.deals, 1);
  });
  it("groups brands without a client by name", () => {
    const s = summarizeBarter([e({ clientId: null, brandName: "Zed " }), e({ id: "b2", clientId: null, brandName: "zed" })], "2026-27");
    assert.equal(s.brands.length, 1);
  });
  it("CSV neutralises formulas", () => {
    assert.match(buildBarterCsv([e({ brandName: "=cmd" })], new Map()), /'=cmd/);
  });
});
