import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reminderBlocker } from "./engine";

const ok = {
  invoice: { reminders_paused: false, public_token: "t", client_id: "c" },
  client: { email: "a@b.in", reminders_paused: false },
  seller: { invoice_send_reminders: true },
  paymentReported: false,
  payableNow: 100,
};

describe("reminder blockers", () => {
  it("holds records under review and missing seller settings", () => {
    assert.equal(reminderBlocker({ ...ok, client: { ...ok.client, needs_review: true } }), "paused_client");
    assert.equal(reminderBlocker({ ...ok, seller: null }), "off_for_seller");
  });
  it("sends when nothing blocks", () => assert.equal(reminderBlocker(ok), null));
  it("honours the seller's 'send reminders' switch (was ignored before 2.2)", () =>
    assert.equal(reminderBlocker({ ...ok, seller: { invoice_send_reminders: false } }), "off_for_seller"));
  it("honours per-invoice and per-client pauses", () => {
    assert.equal(reminderBlocker({ ...ok, invoice: { ...ok.invoice, reminders_paused: true } }), "paused_invoice");
    assert.equal(reminderBlocker({ ...ok, client: { ...ok.client, reminders_paused: true } }), "paused_client");
  });
  it("waits when the client reported a payment, and skips TDS-only balances", () => {
    assert.equal(reminderBlocker({ ...ok, paymentReported: true }), "payment_reported");
    assert.equal(reminderBlocker({ ...ok, payableNow: 0 }), "nothing_due");
  });
  it("needs a link and a client email", () => {
    assert.equal(reminderBlocker({ ...ok, invoice: { ...ok.invoice, public_token: null } }), "no_link");
    assert.equal(reminderBlocker({ ...ok, client: { email: null, reminders_paused: false } }), "no_client_email");
  });
});
