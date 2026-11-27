import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { quickSetupSchema } from "./schemas";
import { gstinCheckDigit } from "@/features/compliance/check/gstin";

const GOOD_GSTIN = "23ABCDE1234F1Z" + gstinCheckDigit("23ABCDE1234F1Z");

describe("one-screen onboarding validation", () => {
  it("non-GST: needs only a name and a state", () => {
    const r = quickSetupSchema.safeParse({ persona: "freelancer", legalName: "Riya Sharma", gstRegistered: false, stateCode: "23" });
    assert.ok(r.success);
    assert.equal(r.data.stateCode, "23");
  });

  it("non-GST: rejects a missing state", () => {
    const r = quickSetupSchema.safeParse({ persona: "freelancer", legalName: "Riya", gstRegistered: false, stateCode: "" });
    assert.ok(!r.success);
    assert.ok(r.error.flatten().fieldErrors.stateCode);
  });

  it("GST: state comes from the GSTIN, not the form", () => {
    const r = quickSetupSchema.safeParse({
      persona: "freelancer",
      legalName: "Riya",
      gstRegistered: true,
      stateCode: "07",
      gstin: GOOD_GSTIN.toLowerCase(),
      addressLine1: "12 MG Road",
      city: "Indore",
    });
    assert.ok(r.success);
    assert.equal(r.data.stateCode, "23");
    assert.equal(r.data.gstin, GOOD_GSTIN);
  });

  it("GST: requires GSTIN, address and city", () => {
    const r = quickSetupSchema.safeParse({ persona: "freelancer", legalName: "Riya", gstRegistered: true });
    assert.ok(!r.success);
    const f = r.error.flatten().fieldErrors;
    assert.ok(f.gstin && f.addressLine1 && f.city);
  });

  it("requires a persona", () => {
    const r = quickSetupSchema.safeParse({ legalName: "Riya", gstRegistered: false, stateCode: "23" });
    assert.ok(!r.success);
    assert.ok(r.error.flatten().fieldErrors.persona);
  });

  it("agency must name the agency", () => {
    const base = { persona: "agency", legalName: "Riya", gstRegistered: false, stateCode: "23" } as const;
    assert.ok(!quickSetupSchema.safeParse(base).success);
    assert.ok(quickSetupSchema.safeParse({ ...base, businessName: "Pixel & Co" }).success);
  });

  it("catches a GSTIN typo (check digit) during onboarding", () => {
    const bad = GOOD_GSTIN.slice(0, 14) + (GOOD_GSTIN[14] === "A" ? "B" : "A");
    const r = quickSetupSchema.safeParse({
      persona: "freelancer", legalName: "Riya", gstRegistered: true, gstin: bad, addressLine1: "1 Rd", city: "Indore",
    });
    assert.ok(!r.success);
    assert.match(r.error.flatten().fieldErrors.gstin?.[0] ?? "", /typo/);
  });
});

import { taxInfoSchema } from "@/features/profile/schemas";

describe("turning GST off in settings", () => {
  it("accepts the leftover GSTIN in the hidden field", () => {
    const r = taxInfoSchema.safeParse({ gstRegistered: false, gstin: "23ABCDE1234F1Z5", pan: "ABCDE1234F", stateCode: "23", country: "IN" });
    assert.ok(r.success);
  });
});
