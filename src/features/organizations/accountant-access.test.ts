import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { accountantCanOpen } from "./accountant-access";

describe("accountant routes", () => {
  it("allows the money side and personal settings", () => {
    for (const p of ["/dashboard/compliance", "/dashboard/invoices", "/dashboard/invoices/abc", "/dashboard/invoices/tds", "/dashboard/collectant/invoices", "/dashboard/settings/profile", "/dashboard/settings/data", "/dashboard/organizations"]) {
      assert.equal(accountantCanOpen(p), true, p);
    }
  });
  it("blocks creating/editing invoices and the rest of the workspace", () => {
    for (const p of ["/dashboard", "/dashboard/invoices/new", "/dashboard/invoices/abc/edit", "/dashboard/collectant/bank", "/dashboard/collectant", "/dashboard/projects", "/dashboard/clients", "/dashboard/contracts/x", "/dashboard/settings/company", "/dashboard/pulse", "/dashboard/invoicesX"]) {
      assert.equal(accountantCanOpen(p), false, p);
    }
  });
});
