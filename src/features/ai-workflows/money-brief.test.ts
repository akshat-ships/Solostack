import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildMoneyBrief, BRIEF_LIMIT, type BriefInput } from "./money-brief";
import type { OpenInvoice } from "@/features/collections/ageing";

const inv = (o: Partial<OpenInvoice>): OpenInvoice => ({
  id: "11111111-1111-1111-1111-11111111111" + (o.invoiceNumber?.slice(-1) ?? "1"),
  invoiceNumber: "INV-1",
  clientId: "c1",
  clientName: "Acme",
  currency: "INR",
  issueDate: "2026-10-01",
  dueDate: "2026-11-01",
  outstanding: 50000,
  remindersPaused: false,
  clientRemindersPaused: false,
  lastReminderAt: null,
  pendingClaim: false,
  msmeDueDate: null,
  ...o,
});
const base = (o: Partial<BriefInput> = {}): BriefInput => ({ today: "2026-11-26", open: [], history: [], claims: [], milestones: [], compliance: null, ...o });
const U = (n: number) => `22222222-2222-2222-2222-22222222222${n}`;

describe("money brief", () => {
  it("is all clear with nothing to do", () => {
    const b = buildMoneyBrief(base());
    assert.equal(b.allClear, true);
    assert.equal(b.headline, "All clear — nothing outstanding.");
  });

  it("puts payment reports first, then milestones, MSME, GST due soon, overdue", () => {
    const b = buildMoneyBrief(
      base({
        open: [
          inv({ invoiceNumber: "INV-2", dueDate: "2026-11-01", outstanding: 118000 }),
          inv({ invoiceNumber: "INV-3", dueDate: "2026-11-10", msmeDueDate: "2026-11-20" }),
        ],
        claims: [{ claimId: U(1), invoiceId: U(2), invoiceNumber: "INV-9", client: "Kite", amount: 20000, currency: "INR", reference: "432912345678" }],
        milestones: [{ milestoneId: U(3), label: "Design", amount: 40000, currency: "INR", proposalTitle: "Website", proposalId: U(4), client: "Blue" }],
        compliance: { gstRegistered: true, filingFrequencySet: true, returns: [{ form: "GSTR-1", period: "Nov 2026", dueDate: "2026-11-28" }], tdsCertificatesPending: 2, tdsAwaitingAmount: 5000, invoicesWithErrors: 0, creditNoteCutoff: null },
      }),
    );
    assert.deepEqual(b.items.map((i) => i.kind), ["claim", "milestone", "msme", "gst_return", "overdue", "tds"]);
    const claim = b.items[0]!;
    assert.ok(claim.primary.type === "money" && claim.primary.request.action === "payment_claim.confirm");
    assert.match(claim.detail, /432912345678/);
    assert.equal(b.items[3]!.title, "GSTR-1 for Nov 2026 due in 2 days");
    const chase = b.items.find((i) => i.kind === "overdue")!;
    assert.ok(chase.primary.type === "money" && chase.primary.request.action === "invoice.whatsapp_reminder");
    assert.match(b.headline, /overdue · 6 things to do$/);
  });

  it("never lists a claimed invoice twice and caps the list", () => {
    const open = Array.from({ length: 9 }, (_, i) => inv({ invoiceNumber: `INV-${i}`, dueDate: "2026-10-01" }));
    open[0] = { ...open[0]!, pendingClaim: true };
    const b = buildMoneyBrief(
      base({
        open,
        claims: [{ claimId: U(1), invoiceId: open[0]!.id, invoiceNumber: "INV-0", client: "Acme", amount: 1, currency: "INR", reference: null }],
        compliance: { gstRegistered: true, filingFrequencySet: false, returns: [], tdsCertificatesPending: 1, tdsAwaitingAmount: 0, invoicesWithErrors: 3, creditNoteCutoff: { forFy: "2025-26", date: "2026-11-30" } },
      }),
    );
    assert.ok(b.items.length <= BRIEF_LIMIT);
    assert.equal(b.items.filter((i) => i.id === `chase:${open[0]!.id}`).length, 0);
    assert.ok(b.items.some((i) => i.kind === "gst_frequency"));
    assert.equal(b.items.find((i) => i.kind === "credit_cutoff")!.priority, 55);
  });

  it("ignores returns more than a week out", () => {
    const b = buildMoneyBrief(
      base({ compliance: { gstRegistered: true, filingFrequencySet: true, returns: [{ form: "GSTR-3B", period: "Nov 2026", dueDate: "2026-12-20" }], tdsCertificatesPending: 0, tdsAwaitingAmount: 0, invoicesWithErrors: 0, creditNoteCutoff: null } }),
    );
    assert.equal(b.allClear, true);
  });
});
