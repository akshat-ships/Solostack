import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextReminderOffset, normalizeOffsets, toneFor, whatsappLink, whatsappReminderText } from "./engine";

const offsets = [-3, -1, 1, 7, 14];
const at = (today: string, lastOffset: number | null = null) =>
  nextReminderOffset({ offsets, dueDate: "2026-11-20", today, lastOffset });

describe("reminder schedule", () => {
  it("sends each step on its day, once", () => {
    assert.equal(at("2026-11-17"), -3);
    assert.equal(at("2026-11-17", -3), null);
    assert.equal(at("2026-11-19", -3), -1);
    assert.equal(at("2026-11-20", -1), null, "no on-day step in this schedule");
    assert.equal(at("2026-11-21", -1), 1);
    assert.equal(at("2026-11-27", 1), 7);
    assert.equal(at("2026-12-04", 7), 14);
    assert.equal(at("2026-12-10", 14), null);
  });
  it("catches up a missed run within 2 days, but doesn't burst after a long gap", () => {
    assert.equal(at("2026-11-29", 1), 7, "cron missed 27th and 28th");
    assert.equal(at("2026-11-30", 1), null, "3 days late — skip, wait for next step");
    assert.equal(at("2026-12-05", null), 14, "only the latest step, not 1/7/14");
  });
  it("never sends a step before it's due or below the last one", () => {
    assert.equal(at("2026-11-10"), null);
    assert.equal(at("2026-11-21", 7), null);
  });
  it("normalises offsets", () => {
    assert.deepEqual(normalizeOffsets([7, 1, 7, -40, 200, 0]), [0, 1, 7]);
  });
  it("tone gets firmer and the last step is final", () => {
    assert.equal(toneFor(-3, offsets), "upcoming");
    assert.equal(toneFor(0, [0, 3]), "due_today");
    assert.equal(toneFor(1, offsets), "friendly");
    assert.equal(toneFor(7, offsets), "firm");
    assert.equal(toneFor(14, offsets), "final");
    assert.equal(toneFor(3, [3]), "friendly", "a single after-step isn't 'final'");
  });
});

describe("WhatsApp", () => {
  it("adds +91 to 10-digit numbers and encodes the text", () => {
    const link = whatsappLink("98765 43210", "Hi & bye");
    assert.equal(link, "https://wa.me/919876543210?text=Hi%20%26%20bye");
    assert.equal(whatsappLink(null, "x"), "https://wa.me/?text=x");
    assert.equal(whatsappLink("+44 7700 900123", "x"), "https://wa.me/447700900123?text=x");
  });
  it("writes an overdue message with the pay link", () => {
    const t = whatsappReminderText({ clientName: "Ravi", senderName: "Akshat", invoiceNumber: "INV-1", amountFormatted: "₹11,800", dueDate: "2026-11-10", daysFromDue: 10, payUrl: "https://x/i/t" });
    assert.match(t, /10 days overdue/);
    assert.match(t, /this week/);
    assert.match(t, /https:\/\/x\/i\/t/);
  });
});

import { nextScheduledReminderDate } from "./engine";
describe("next reminder date", () => {
  it("shows the next step's date, or today if it's due now", () => {
    assert.equal(nextScheduledReminderDate({ offsets, dueDate: "2026-11-20", today: "2026-11-10", lastOffset: null }), "2026-11-17");
    assert.equal(nextScheduledReminderDate({ offsets, dueDate: "2026-11-20", today: "2026-11-22", lastOffset: -1 }), "2026-11-22");
    assert.equal(nextScheduledReminderDate({ offsets, dueDate: "2026-11-20", today: "2026-12-10", lastOffset: 14 }), null);
  });
});
