import test from "node:test";
import assert from "node:assert/strict";
import { contactHold } from "./contact";

const clear = {
  invoicePaused: false,
  clientPaused: false,
  clientNeedsReview: false,
  paymentReported: false,
};
test("manual reminders respect invoice, payer, review and reported-payment holds independently", () => {
  assert.equal(contactHold(clear), null);
  for (const field of Object.keys(clear)) assert.ok(contactHold({ ...clear, [field]: true }), field);
  assert.match(contactHold({ ...clear, invoicePaused: true, paymentReported: true })!, /bank/);
});
