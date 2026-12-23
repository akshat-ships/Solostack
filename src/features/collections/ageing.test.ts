import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ageReceivables, bucketFor, chaseToday, clientPaymentLag, expectedCash, type OpenInvoice } from "./ageing";

const inv = (o: Partial<OpenInvoice>): OpenInvoice => ({
  id: o.invoiceNumber ?? "x",
  invoiceNumber: "INV-1",
  clientId: "c1",
  clientName: "Acme",
  currency: "INR",
  issueDate: "2026-10-01",
  dueDate: "2026-11-01",
  outstanding: 10000,
  remindersPaused: false,
  clientRemindersPaused: false,
  lastReminderAt: null,
  pendingClaim: false,
  msmeDueDate: null,
  ...o,
});
const today = "2026-11-25";

describe("ageing", () => {
  it("buckets by days past due", () => {
    assert.equal(bucketFor(0), "current");
    assert.equal(bucketFor(30), "d1_30");
    assert.equal(bucketFor(31), "d31_60");
    assert.equal(bucketFor(91), "d90_plus");
  });
  it("totals per currency, INR first, skips settled", () => {
    const rows = ageReceivables(
      [
        inv({ invoiceNumber: "A", dueDate: "2026-12-01", outstanding: 500 }),
        inv({ invoiceNumber: "B", dueDate: "2026-08-01", outstanding: 1000 }),
        inv({ invoiceNumber: "C", currency: "USD", outstanding: 99999 }),
        inv({ invoiceNumber: "D", outstanding: 0 }),
      ],
      today,
    );
    assert.equal(rows[0]!.currency, "INR");
    assert.equal(rows[0]!.total, 1500);
    assert.equal(rows[0]!.buckets.current, 500);
    assert.equal(rows[0]!.buckets.d90_plus, 1000);
    assert.equal(rows[1]!.buckets.d1_30, 99999);
  });
});

describe("expected cash", () => {
  it("uses each client's median lateness once there are two paid invoices", () => {
    const lag = clientPaymentLag([
      { clientId: "c1", dueDate: "2026-01-01", paidOn: "2026-01-21" },
      { clientId: "c1", dueDate: "2026-02-01", paidOn: "2026-02-21" },
      { clientId: "c2", dueDate: "2026-02-01", paidOn: "2026-05-01" },
    ]);
    assert.equal(lag.get("c1"), 20);
    assert.equal(lag.has("c2"), false);
    const [row] = expectedCash(
      [
        inv({ invoiceNumber: "A", dueDate: "2026-11-10" }), // c1: expected 30 Nov → this week
        inv({ invoiceNumber: "B", clientId: "c2", dueDate: "2026-12-15" }), // no lag: 15 Dec → this month
        inv({ invoiceNumber: "C", clientId: "c2", dueDate: "2026-09-01" }), // long past → stuck
        inv({ invoiceNumber: "D", clientId: "c2", dueDate: "2027-02-01" }),
      ],
      lag,
      today,
    );
    assert.deepEqual(row, { currency: "INR", thisWeek: 10000, thisMonth: 10000, later: 10000, stuck: 10000, unplaced: 0 });
  });

  it("doesn't call a just-overdue invoice 'likely this week' without payment history", () => {
    const [row] = expectedCash([inv({ clientId: "new", dueDate: "2026-11-26" })], new Map(), "2026-11-27");
    assert.equal(row.thisWeek, 0);
    assert.equal(row.unplaced, 10000);
  });
});

describe("chase today", () => {
  it("puts payment reports first, then MSME breaches, then bigger/older overdue", () => {
    const list = chaseToday(
      [
        inv({ invoiceNumber: "small-old", outstanding: 1000, dueDate: "2026-09-01" }),
        inv({ invoiceNumber: "big-new", outstanding: 500000, dueDate: "2026-11-20" }),
        inv({ invoiceNumber: "msme", outstanding: 100, dueDate: "2026-11-20", msmeDueDate: "2026-11-15" }),
        inv({ invoiceNumber: "claim", pendingClaim: true, dueDate: "2026-12-30" }),
        inv({ invoiceNumber: "future", dueDate: "2026-12-30" }),
        inv({ invoiceNumber: "reminded", dueDate: "2026-11-01", lastReminderAt: "2026-11-24T09:00:00Z" }),
      ],
      today,
    );
    assert.deepEqual(list.map((i) => i.invoice.invoiceNumber).slice(0, 2), ["claim", "msme"]);
    assert.ok(!list.some((i) => i.invoice.invoiceNumber === "future"));
    assert.ok(!list.some((i) => i.invoice.invoiceNumber === "reminded"));
    assert.equal(list.find((i) => i.invoice.invoiceNumber === "small-old")!.reason.label, "85 days overdue");
  });
});

it("keeps paused balances in totals and only surfaces a reported payment for verification", () => {
  const invoices = [
    inv({ invoiceNumber: "held", remindersPaused: true }),
    inv({ invoiceNumber: "client hold", clientRemindersPaused: true }),
    inv({ invoiceNumber: "check", remindersPaused: true, pendingClaim: true }),
  ];
  assert.equal(ageReceivables(invoices, today)[0].total, 30000);
  assert.deepEqual(chaseToday(invoices, today).map((item) => item.reason.kind), ["claim"]);
});
