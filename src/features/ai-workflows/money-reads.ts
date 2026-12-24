import "server-only";

/**
 * Ivo's read tools for Tracks 1–3 (Track 4.1): collections, compliance and
 * payment schedules.
 *
 * Every figure comes from the same loaders the Collections and Compliance
 * pages use, so Ivo can never disagree with the screen. Outputs are compact
 * (the retrieval budget is ~6k chars), carry explicit caveats where a number
 * is an estimate, and link to the page that has the detail.
 */

import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import { loadCollections } from "@/features/collections/server";
import {
  ageReceivables,
  chaseToday,
  clientPaymentLag,
  daysBetween,
  expectedCash,
} from "@/features/collections/ageing";
import { runHealthCheck } from "@/features/compliance/check/server";
import { gstRegistrationThreshold, upcomingGstReturns } from "@/features/compliance/rules/gst-returns";
import { loadTdsLedger } from "@/features/compliance/tds/server";
import { loadSchedule } from "@/features/proposals/schedule/server";
import type { PaymentMilestoneRow } from "@/lib/supabase/types";
import { fitList } from "./retrieval";

const r2 = (n: number) => Math.round(n * 100) / 100;

export async function readCollections() {
  const { today, open, history } = await loadCollections();
  if (open.length === 0) {
    return { today, nothingOutstanding: true, note: "No sent invoice is unpaid right now.", page: "/dashboard/collectant/invoices" };
  }
  const ageing = ageReceivables(open, today);
  const lag = clientPaymentLag(history);
  const forecast = expectedCash(open, lag, today);
  const chase = chaseToday(open, today, 6);

  const db = asOrgClient(await getServerSupabase());
  const { data: claimRows } = await db
    .from("payment_claims")
    .select("id, invoice_id, amount, paid_on, method, reference, payer_name, created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(5);
  const byId = new Map(open.map((o) => [o.id, o]));

  const owing = new Map<string, { client: string; clientId: string | null; outstanding: number; invoices: number; oldestDaysOverdue: number }>();
  for (const i of open) {
    if (i.currency !== "INR" || i.outstanding <= 0) continue;
    const k = i.clientId ?? "none";
    const row = owing.get(k) ?? { client: i.clientName, clientId: i.clientId, outstanding: 0, invoices: 0, oldestDaysOverdue: 0 };
    row.outstanding = r2(row.outstanding + i.outstanding);
    row.invoices += 1;
    row.oldestDaysOverdue = Math.max(row.oldestDaysOverdue, daysBetween(i.dueDate, today));
    owing.set(k, row);
  }

  return {
    today,
    note: "Amounts are cash still payable after expected TDS. 'expectedCash' is an estimate from each client's usual lateness (needs 2+ paid invoices); say so when you quote it.",
    page: "/dashboard/collectant/invoices",
    ageing: ageing.map((a) => ({ currency: a.currency, total: a.total, buckets: a.buckets, counts: a.counts })),
    expectedCash: forecast,
    chaseToday: chase.map((c) => ({
      invoiceId: c.invoice.id,
      invoiceNumber: c.invoice.invoiceNumber,
      client: c.invoice.clientName,
      outstanding: c.invoice.outstanding,
      currency: c.invoice.currency,
      daysOverdue: c.daysOverdue,
      reason: c.reason.label,
      remindersPaused: c.invoice.remindersPaused || c.invoice.clientRemindersPaused,
    })),
    topOwing: [...owing.values()]
      .sort((a, b) => b.outstanding - a.outstanding)
      .slice(0, 6)
      .map((o) => ({ ...o, usuallyPaysDaysLate: o.clientId ? (lag.get(o.clientId) ?? null) : null })),
    pendingPaymentReports: ((claimRows as Array<{ id: string; invoice_id: string; amount: number; paid_on: string; method: string; reference: string | null; payer_name: string | null }> | null) ?? []).map((c) => ({
      claimId: c.id,
      invoiceId: c.invoice_id,
      invoiceNumber: byId.get(c.invoice_id)?.invoiceNumber ?? null,
      client: byId.get(c.invoice_id)?.clientName ?? null,
      amount: Number(c.amount),
      paidOn: c.paid_on,
      method: c.method,
      reference: c.reference,
    })),
    pendingPaymentReportsNote: "A pending report means the client says they paid; it is NOT recorded until the user confirms it against their bank.",
  };
}

export async function readCompliance() {
  const [h, tds] = await Promise.all([runHealthCheck(), loadTdsLedger(null)]);
  const registered = h.seller?.gst_registered ?? false;
  const frequency = h.seller?.gst_filing_frequency ?? null;
  const threshold = gstRegistrationThreshold(h.seller?.state_code ?? null);
  return {
    today: h.today,
    financialYear: h.financialYear,
    page: "/dashboard/compliance",
    disclaimer: "Reminders and checks only — Stackivo doesn't file returns or give tax advice. Suggest confirming with their CA for anything material.",
    gst: {
      registered,
      filingFrequency: frequency,
      upcomingReturns:
        registered && frequency
          ? upcomingGstReturns({ asOf: h.today, frequency, stateCode: h.seller?.state_code ?? null, count: 4 })
          : [],
      ...(registered && !frequency ? { action: "Filing frequency isn't set — the user can set monthly/quarterly on the Compliance page to see due dates." } : {}),
      turnoverThisFy: h.turnover,
      registrationThreshold: registered ? null : threshold,
      nearRegistrationThreshold: !registered && h.turnover >= threshold * 0.75,
    },
    invoiceChecks: {
      checked: h.invoicesChecked,
      withErrors: h.invoicesWithErrors.length,
      withWarnings: h.invoicesWithWarnings,
      errorExamples: h.invoicesWithErrors.slice(0, 5).map((e) => ({
        invoiceId: e.id,
        invoiceNumber: e.number,
        issue: e.issues[0]?.message ?? null,
      })),
    },
    tds: {
      financialYear: tds.summary.financialYear,
      expected: tds.summary.expected,
      deducted: tds.summary.deducted,
      certificatesPending: tds.summary.certificatesPending,
      deductedAwaitingCertificate: tds.summary.deductedAwaitingCertificate,
      clientsWithPendingCertificates: tds.summary.clients
        .filter((c) => c.certificatesPending > 0)
        .slice(0, 6)
        .map((c) => ({ client: c.clientName, pending: c.certificatesPending, deducted: c.deducted })),
      page: "/dashboard/invoices/tds",
    },
    msme: {
      invoicesPast45Days: h.msmeOverdue,
      note: "Under the MSMED Act the buyer owes compound interest at 3x the RBI bank rate after 45 days; each invoice page has the interest claim and notice.",
    },
    creditNoteCutoff: h.creditNoteCutoff,
  };
}

export async function readPaymentSchedules() {
  const db = asOrgClient(await getServerSupabase());
  const { data: ms } = await db
    .from("payment_milestones")
    .select("proposal_id")
    .order("created_at", { ascending: false })
    .limit(400);
  const ids = [...new Set(((ms as Array<Pick<PaymentMilestoneRow, "proposal_id">> | null) ?? []).map((m) => m.proposal_id))].slice(0, 8);
  if (!ids.length) {
    return { noSchedules: true, note: "No proposal has a payment schedule yet. Schedules are set on a proposal (deposit + milestones + balance)." };
  }
  const { data: props } = await db
    .from("proposals")
    .select("id, title, status, subtotal, currency, client_id, clients(full_name, company_name)")
    .in("id", ids);
  const raw = await getServerSupabase();
  const rows = await Promise.all(
    ((props as Array<{ id: string; title: string; status: string; subtotal: number; currency: string; clients: { full_name: string | null; company_name: string | null } | null }> | null) ?? []).map(async (p) => {
      const schedule = await loadSchedule(raw, p.id, Number(p.subtotal) || 0);
      const billable = ["accepted", "converted"].includes(p.status);
      const payments = schedule.map((m) => ({
        milestoneId: m.id,
        label: m.label,
        amountBeforeGst: m.amount,
        state:
          m.status === "cancelled"
            ? "cancelled"
            : !m.invoice || m.invoice.status === "cancelled"
              ? billable
                ? "ready_to_invoice"
                : "scheduled"
              : m.invoice.status === "paid"
                ? "paid"
                : "invoiced",
        invoiceNumber: m.invoice && m.invoice.status !== "cancelled" ? m.invoice.number : null,
        onAcceptance: m.onAcceptance,
      }));
      return {
        proposalId: p.id,
        proposal: p.title,
        client: p.clients?.company_name || p.clients?.full_name || null,
        proposalStatus: p.status,
        currency: p.currency,
        payments,
        paidBeforeGst: r2(payments.filter((x) => x.state === "paid").reduce((s, x) => s + x.amountBeforeGst, 0)),
        totalBeforeGst: r2(payments.reduce((s, x) => s + x.amountBeforeGst, 0)),
        page: `/dashboard/proposals/${p.id}`,
      };
    }),
  );
  // Proposals with something to bill first; fully paid ones last.
  const rank = (r: (typeof rows)[number]) =>
    r.payments.some((x) => x.state === "ready_to_invoice") ? 0 : r.payments.some((x) => x.state === "invoiced") ? 1 : 2;
  const sorted = rows.sort((a, b) => rank(a) - rank(b));
  return fitList(
    {
      note: "Amounts are before GST. 'ready_to_invoice' = the client accepted and this payment isn't billed yet; the user raises it with 'Invoice now' on the proposal or project page.",
    },
    "schedules",
    sorted,
  );
}
