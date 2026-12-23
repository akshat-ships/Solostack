import "server-only";

import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import { pagesById } from "@/features/deals/paging";
import { istDateOf } from "@/features/compliance/msme/claim";
import { settlementFromSummary } from "@/features/invoices/settlement";
import type { OpenInvoice, PaidHistory } from "./ageing";
import type { MatchableInvoice, PendingClaimRef } from "./bank/match";

const OPEN = ["sent", "viewed", "overdue", "partially_paid"] as const;

interface InvoiceSummary {
  id: string;
  invoice_number: string;
  client_id: string | null;
  currency: string;
  issue_date: string;
  due_date: string;
  status: string;
  total_amount: number;
  payment_amount: number | null;
  tds_applicable: boolean | null;
  tds_expected_amount: number | null;
  tds_deducted_amount: number | null;
  credited_amount: number | null;
  reminders_paused: boolean | null;
  reminder_last_sent_at: string | null;
  msme_applicable: boolean | null;
  msme_due_date: string | null;
}
interface ClientNames {
  id: string;
  full_name: string;
  needs_review: boolean | null;
  company_name: string | null;
  business_name: string | null;
  reminders_paused: boolean | null;
}

const COLS =
  "id, invoice_number, client_id, currency, issue_date, due_date, status, total_amount, payment_amount, tds_applicable, tds_expected_amount, tds_deducted_amount, credited_amount, reminders_paused, reminder_last_sent_at, msme_applicable, msme_due_date";

/** Open invoices of the active org with what's still payable (RLS-scoped). */
async function loadOpen() {
  const db = asOrgClient(await getServerSupabase());
  // Neither a database page cap nor a failed claim lookup may hide an unpaid
  // invoice or make a reported transfer look safe to chase.
  const invoicePages = pagesById(async (after) => {
    let query = db
      .from("invoices")
      .select(COLS, after ? {} : { count: "exact" })
      .in("status", [...OPEN])
      .order("id")
      .limit(200);
    if (after) query = query.gt("id", after);
    return await query;
  });
  const invoices: InvoiceSummary[] = [];
  for await (const page of invoicePages) invoices.push(...page);
  invoices.sort((left, right) => (left.due_date ?? "").localeCompare(right.due_date ?? ""));
  const clientIds = [
    ...new Set(invoices.map((i) => i.client_id).filter((x): x is string => Boolean(x))),
  ];
  const clients = new Map<string, ClientNames>();
  for (let i = 0; i < clientIds.length; i += 50) {
    const { data, error } = await db
      .from("clients")
      .select("id, full_name, company_name, business_name, reminders_paused, needs_review")
      .in("id", clientIds.slice(i, i + 50));
    if (error || !data) throw new Error("Could not verify client reminder preferences.");
    for (const client of data) clients.set(client.id, client);
  }
  const claims: Array<{ id: string; invoice_id: string; amount: number; reference: string | null }> =
    [];
  if (invoices.length) {
    const claimPages = pagesById(async (after) => {
      let query = db
        .from("payment_claims")
        .select("id, invoice_id, amount, reference", after ? {} : { count: "exact" })
        .eq("status", "pending")
        .order("id")
        .limit(200);
      if (after) query = query.gt("id", after);
      return await query;
    });
    for await (const page of claimPages) claims.push(...page);
  }
  return { db, invoices, clients, claims };
}

const displayName = (c: ClientNames | undefined) =>
  c?.company_name || c?.business_name || c?.full_name || "No client";

export async function loadCollections(): Promise<{
  today: string;
  open: OpenInvoice[];
  history: PaidHistory[];
}> {
  const today = istDateOf();
  const { db, invoices, clients, claims } = await loadOpen();
  const claimed = new Set(claims.map((c) => c.invoice_id));
  const open: OpenInvoice[] = invoices.map((i) => {
    const c = i.client_id ? clients.get(i.client_id) : undefined;
    return {
      id: i.id,
      invoiceNumber: i.invoice_number,
      clientId: i.client_id,
      clientName: displayName(c),
      currency: i.currency || "INR",
      issueDate: i.issue_date,
      dueDate: i.due_date,
      outstanding: settlementFromSummary(i).payableNow,
      remindersPaused: Boolean(i.reminders_paused),
      clientRemindersPaused: Boolean((i.client_id && !c) || c?.reminders_paused || c?.needs_review),
      lastReminderAt: i.reminder_last_sent_at,
      pendingClaim: claimed.has(i.id),
      msmeDueDate: i.msme_applicable ? i.msme_due_date : null,
    };
  });

  const since = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const { data: paid, error } = await db
    .from("invoices")
    .select("client_id, due_date, paid_at")
    .eq("status", "paid")
    .gte("paid_at", since)
    .order("paid_at", { ascending: false })
    .limit(3000);
  if (error) throw new Error("Could not load payment history.");
  const history: PaidHistory[] = (
    (paid as Array<{ client_id: string | null; due_date: string; paid_at: string | null }> | null) ?? []
  )
    .filter((p) => p.paid_at && p.due_date)
    .map((p) => ({ clientId: p.client_id, dueDate: p.due_date, paidOn: istDateOf(p.paid_at!) }));
  return { today, open, history };
}

/** Open INR invoices in the shape the bank matcher needs. */
export async function loadMatchables(): Promise<{
  invoices: MatchableInvoice[];
  claims: PendingClaimRef[];
  labels: Map<string, { invoiceNumber: string; clientName: string }>;
  skippedForeign: number;
}> {
  const { invoices, clients, claims } = await loadOpen();
  const inr = invoices.filter((i) => (i.currency || "INR") === "INR");
  const out: MatchableInvoice[] = [];
  const labels = new Map<string, { invoiceNumber: string; clientName: string }>();
  for (const i of inr) {
    const s = settlementFromSummary(i);
    if (s.balance <= 0) continue;
    const c = i.client_id ? clients.get(i.client_id) : undefined;
    out.push({
      id: i.id,
      invoiceNumber: i.invoice_number,
      clientId: i.client_id,
      clientNames: [c?.full_name, c?.company_name, c?.business_name].filter((x): x is string =>
        Boolean(x),
      ),
      issueDate: i.issue_date,
      payableNow: s.payableNow,
      balance: s.balance,
    });
    labels.set(i.id, { invoiceNumber: i.invoice_number, clientName: displayName(c) });
  }
  const openIds = new Set(out.map((o) => o.id));
  return {
    invoices: out,
    claims: claims
      .filter((c) => openIds.has(c.invoice_id))
      .map((c) => ({
        claimId: c.id,
        invoiceId: c.invoice_id,
        amount: Number(c.amount),
        reference: c.reference,
      })),
    labels,
    skippedForeign: invoices.length - inr.length,
  };
}
