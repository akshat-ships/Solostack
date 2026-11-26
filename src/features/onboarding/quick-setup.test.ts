import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { quickSetupSchema } from "./schemas";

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
      gstin: "23abcde1234f1z5",
      addressLine1: "12 MG Road",
      city: "Indore",
    });
    assert.ok(r.success);
    assert.equal(r.data.stateCode, "23");
    assert.equal(r.data.gstin, "23ABCDE1234F1Z5");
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
});
