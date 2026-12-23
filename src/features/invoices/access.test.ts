import test from "node:test";
import assert from "node:assert/strict";
import { invoiceAccess } from "./access";

test("a missing membership, viewer or accountant cannot issue, send or change invoices", () => {
  for (const role of [null, "viewer", "accountant"] as const) {
    assert.equal(invoiceAccess(role, false), "read");
    assert.equal(invoiceAccess(role, true), "read");
  }
});

test("invoice writers need business setup only when they start changing records", () => {
  for (const role of ["owner", "admin", "member"] as const) {
    assert.equal(invoiceAccess(role, false), "setup");
    assert.equal(invoiceAccess(role, true), "write");
  }
});
