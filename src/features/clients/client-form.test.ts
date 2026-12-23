import assert from "node:assert/strict";
import { test } from "node:test";
import { parseClientForm } from "./server-schemas";

function parse(values: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ fullName: "Ambar Studio", ...values }))
    form.set(key, value);
  return parseClientForm(form);
}

test("a domestic client needs only a name and state with the default country", () => {
  const minimal = parse({ stateCode: "06" });
  assert.ok(minimal.success);
  assert.equal(minimal.data.country, "IN");
  assert.equal(minimal.data.remindersPaused, false);
  assert.equal(minimal.data.billingAddress, undefined);
  assert.equal(parse({}).success, false);
  assert.equal(parse({ fullName: " ", stateCode: "06" }).success, false);
  assert.equal(
    parse({ stateCode: "06", email: "", phone: "", businessName: "", notes: "", billingAddress: "" })
      .success,
    true,
  );
});

test("foreign clients can be entered without an Indian state", () => {
  const result = parse({ country: "US", currency: "USD" });
  assert.ok(result.success);
  assert.equal(result.data.currency, "USD");
  assert.equal(result.data.stateCode, undefined);
});

test("a saved GST client keeps the registration and contact hold when details are present", () => {
  const values = {
    gstRegistered: "true",
    gstin: "06AAAAA0000A1Z5",
    billingAddress: "Sample Road",
    stateCode: "06",
    remindersPaused: "true",
  };
  const result = parse(values);
  assert.ok(result.success);
  assert.equal(result.data.remindersPaused, true);
  assert.equal(result.data.gstRegistered, true);
  assert.equal(parse({ ...values, billingAddress: "" }).success, false);
  assert.equal(parse({ ...values, stateCode: "07" }).success, false);
  assert.equal(parse({ ...values, country: "US" }).success, false);
});
