import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canAccessCollectantPreview, canAccessPilot, canEnrollPilotInvoice } from "./pilot-access";

describe("collections pilot rollout", () => {
  it("defaults to disabled and requires an explicitly allowlisted active workspace", () => {
    assert.equal(canAccessPilot("org-a", "owner", undefined), false);
    assert.equal(canAccessPilot("org-a", "owner", ""), false);
    assert.equal(canAccessPilot("org-a", "owner", "org-b"), false);
    assert.equal(canAccessPilot(null, "owner", "org-a"), false);
    assert.equal(canAccessPilot("org-a", "owner", "org-b, org-a"), true);
  });
  it("allows only operators and rejects read-only roles even if allowlisted", () => {
    for (const role of ["owner", "admin", "member"]) assert.equal(canAccessPilot("org-a", role, "org-a"), true);
    for (const role of ["accountant", "viewer", null]) assert.equal(canAccessPilot("org-a", role, "org-a"), false);
  });
  it("requires independent explicit access to the synthetic preview", () => {
    assert.equal(canAccessCollectantPreview("org-a", "owner", undefined), false);
    assert.equal(canAccessCollectantPreview("org-a", "owner", "org-b"), false);
    assert.equal(canAccessCollectantPreview("org-a", "member", "org-a"), true);
    assert.equal(canAccessCollectantPreview("org-a", "viewer", "org-a"), false);
    assert.equal(canAccessPilot("org-a", "member", undefined), false);
  });
  it("only permits enrolment of overdue, collectible invoices with a payer", () => {
    const invoice = { clientId: "payer-a", dueDate: "2026-12-01", status: "overdue", payableNow: 1000 };
    assert.equal(canEnrollPilotInvoice(invoice, "2026-12-05"), true);
    for (const patch of [{ clientId: null }, { dueDate: null }, { dueDate: "2026-12-05" }, { status: "draft" }, { status: "cancelled" }, { status: "paid" }, { payableNow: 0 }, { payableNow: NaN }]) {
      assert.equal(canEnrollPilotInvoice({ ...invoice, ...patch }, "2026-12-05"), false);
    }
  });
});
