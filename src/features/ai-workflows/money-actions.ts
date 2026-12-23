"use server";

/**
 * Track 4.2 — prepare an approval card for an Ivo money action.
 *
 * Reads only (through RLS, active org). Checks the record exists and is in a
 * state where the action makes sense, and spells out exactly what approving
 * it will do. Execution lives in tool-actions.ts behind the approval runner.
 */

import { randomUUID } from "node:crypto";
import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getCurrentOrgRole } from "@/features/organizations/server-context";
import { formatCurrencyAmount } from "@/lib/format";
import { checkReminderContact } from "@/features/invoices/reminders/contact-server";
import { settlementFromSummary } from "@/features/invoices/settlement";
import { computeCreditNote } from "@/features/compliance/credit-notes/compute";
import { istDateOf } from "@/features/compliance/msme/claim";
import { loadSchedule } from "@/features/proposals/schedule/server";
import { moneyActionRequestSchema, type MoneyActionCard } from "./money-action-types";

type Prepared = { ok: true; data: MoneyActionCard } | { ok: false; error: string };

const INVOICE_COLS =
  "id, invoice_number, client_id, status, currency, issue_date, total_amount, payment_amount, subtotal, discount_amount, cgst_amount, sgst_amount, igst_amount, tds_applicable, tds_expected_amount, tds_deducted_amount, credited_amount, reminders_paused, public_token";

const CREDIT_REASON_LABEL: Record<string, string> = {
  deficiency: "Deficiency in service",
  post_sale_discount: "Discount after sale",
  rate_correction: "Rate correction",
  cancellation: "Cancelled",
  return: "Returned / not delivered",
  other: "Other",
};

export async function prepareMoneyActionAction(input: unknown): Promise<Prepared> {
  const parsed = moneyActionRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Ivo couldn't prepare that action." };
  const role = await getCurrentOrgRole();
  if (role !== "owner" && role !== "admin" && role !== "member") {
    return { ok: false, error: "Your role can view but not change records." };
  }
  const { action, entityId, params } = parsed.data;
  const db = asOrgClient(await getServerSupabase());
  const card = (c: Omit<MoneyActionCard, "approvalId" | "action" | "entityId" | "params">): Prepared => ({
    ok: true,
    data: { approvalId: randomUUID(), action, entityId, params, ...c },
  });

  const loadInvoice = async (id: string) => {
    const { data } = await db.from("invoices").select(INVOICE_COLS).eq("id", id).maybeSingle();
    return data as (Record<string, unknown> & { id: string; invoice_number: string; client_id: string | null; status: string; currency: string; public_token: string | null; reminders_paused: boolean | null }) | null;
  };
  const clientName = async (id: string | null) => {
    if (!id) return "No client";
    const { data } = await db.from("clients").select("full_name, company_name").eq("id", id).maybeSingle();
    const c = data as { full_name?: string | null; company_name?: string | null } | null;
    return c?.company_name || c?.full_name || "Client";
  };
  const OPEN = ["sent", "viewed", "overdue", "partially_paid"];

  if (action === "payment_claim.confirm" || action === "payment_claim.reject") {
    const { data } = await db
      .from("payment_claims")
      .select("id, invoice_id, amount, paid_on, method, reference, status")
      .eq("id", entityId)
      .maybeSingle();
    const claim = data as { id: string; invoice_id: string; amount: number; paid_on: string; method: string; reference: string | null; status: string } | null;
    if (!claim) return { ok: false, error: "That payment report wasn't found." };
    if (claim.status !== "pending") return { ok: false, error: `That payment report is already ${claim.status}.` };
    const inv = await loadInvoice(claim.invoice_id);
    if (!inv) return { ok: false, error: "The invoice for that report wasn't found." };
    const who = await clientName(inv.client_id);
    const amount = formatCurrencyAmount(Number(claim.amount), inv.currency);
    const lines = [
      `${who} · ${inv.invoice_number}`,
      `${amount} by ${claim.method.replace(/_/g, " ")} on ${claim.paid_on}`,
      claim.reference ? `Reference / UTR: ${claim.reference}` : "No reference given",
    ];
    if (action === "payment_claim.confirm") {
      return card({
        title: "Confirm this payment",
        lines,
        effect: `Records ${amount} against ${inv.invoice_number} (TDS worked out as usual) and issues a receipt. Only approve if it's in your bank.`,
        confirmLabel: "Yes, it's in my bank",
        tone: "money",
        href: `/dashboard/invoices/${inv.id}`,
      });
    }
    return card({
      title: "Reject this payment report",
      lines: [...lines, params.reason ? `Reason: ${params.reason}` : "No reason given"],
      effect: "Marks the report as not received and lets reminders resume. The client isn't emailed from here — do that from the invoice page if you want them told.",
      confirmLabel: "Reject report",
      tone: "neutral",
      href: `/dashboard/invoices/${inv.id}`,
    });
  }

  if (action === "milestone.invoice") {
    const { data } = await db.from("payment_milestones").select("id, proposal_id").eq("id", entityId).maybeSingle();
    const m = data as { id: string; proposal_id: string } | null;
    if (!m) return { ok: false, error: "That payment wasn't found." };
    const { data: p } = await db.from("proposals").select("id, title, status, subtotal, currency, client_id").eq("id", m.proposal_id).maybeSingle();
    const proposal = p as { id: string; title: string; status: string; subtotal: number; currency: string; client_id: string | null } | null;
    if (!proposal) return { ok: false, error: "That proposal wasn't found." };
    if (!["accepted", "converted"].includes(proposal.status)) return { ok: false, error: "The client hasn't accepted that proposal yet." };
    if (!proposal.client_id) return { ok: false, error: "Add a client to the proposal first." };
    const schedule = await loadSchedule(await getServerSupabase(), proposal.id, Number(proposal.subtotal) || 0);
    const me = schedule.find((s) => s.id === m.id);
    if (!me) return { ok: false, error: "That payment wasn't found." };
    if (me.invoice && me.invoice.status !== "cancelled") return { ok: false, error: `That payment is already invoiced (${me.invoice.number}).` };
    const who = await clientName(proposal.client_id);
    return card({
      title: `Invoice “${me.label}”`,
      lines: [`${who} · ${proposal.title}`, `${formatCurrencyAmount(me.amount, proposal.currency)} before GST (payment ${me.position + 1} of ${schedule.length})`],
      effect: `Creates the invoice and emails it to ${who}.`,
      confirmLabel: "Create and send invoice",
      tone: "client",
      href: `/dashboard/proposals/${proposal.id}`,
    });
  }

  if (action === "invoice.reminders_pause" || action === "invoice.reminders_resume" || action === "invoice.whatsapp_reminder" || action === "credit_note.issue") {
    const inv = await loadInvoice(entityId);
    if (!inv) return { ok: false, error: "That invoice wasn't found." };
    const who = await clientName(inv.client_id);
    const s = settlementFromSummary(inv as never);
    const head = `${who} · ${inv.invoice_number} · ${formatCurrencyAmount(s.payableNow, inv.currency)} due`;

    if (action === "invoice.reminders_pause" || action === "invoice.reminders_resume") {
      const pause = action === "invoice.reminders_pause";
      if (Boolean(inv.reminders_paused) === pause) return { ok: false, error: `Reminders for ${inv.invoice_number} are already ${pause ? "paused" : "on"}.` };
      return card({
        title: pause ? "Pause reminders" : "Resume reminders",
        lines: [head],
        effect: pause ? "No automatic reminder emails for this invoice until you turn them back on." : "Automatic reminders resume on your usual schedule.",
        confirmLabel: pause ? "Pause reminders" : "Resume reminders",
        tone: "neutral",
        href: `/dashboard/invoices/${inv.id}`,
      });
    }
    if (action === "invoice.whatsapp_reminder") {
      if (!OPEN.includes(inv.status) || s.payableNow <= 0) return { ok: false, error: `${inv.invoice_number} has nothing left to pay.` };
      const hold = await checkReminderContact(inv);
      if (hold) return { ok: false, error: hold };
      return card({
        title: "WhatsApp reminder",
        lines: [head],
        effect: "Opens WhatsApp with a reminder and the pay link filled in. Nothing is sent until you press send in WhatsApp.",
        confirmLabel: "Open WhatsApp",
        tone: "client",
        href: `/dashboard/invoices/${inv.id}`,
      });
    }
    // credit_note.issue
    if (inv.status === "draft") return { ok: false, error: "That invoice is a draft — edit it instead of issuing a credit note." };
    if (inv.status === "cancelled") return { ok: false, error: "That invoice is cancelled." };
    const mode = params.creditMode ?? (params.creditTaxableAmount ? "partial" : "full");
    if (mode === "partial" && !params.creditTaxableAmount) return { ok: false, error: "Tell Ivo the amount (before GST) to credit." };
    if (!params.creditReason) return { ok: false, error: "Tell Ivo why — e.g. discount after sale, rate correction, cancelled." };
    if (params.creditReason === "other" && !params.reason) return { ok: false, error: "Add a short note for the reason." };
    const amounts = computeCreditNote(
      {
        issueDate: String(inv.issue_date),
        taxableValue: Math.max(0, Number(inv.subtotal) - Number(inv.discount_amount)),
        cgst: Number(inv.cgst_amount) || 0,
        sgst: Number(inv.sgst_amount) || 0,
        igst: Number(inv.igst_amount) || 0,
        total: Number(inv.total_amount) || 0,
        credited: Number(inv.credited_amount) || 0,
      },
      mode === "full" ? { mode: "full" } : { mode: "partial", taxableAmount: params.creditTaxableAmount! },
      istDateOf(),
    );
    if ("error" in amounts) return { ok: false, error: amounts.error };
    return card({
      title: `Credit note against ${inv.invoice_number}`,
      lines: [
        `${who} · ${mode === "full" ? "Full credit" : "Part credit"}`,
        `${formatCurrencyAmount(amounts.taxable, inv.currency)} + ${amounts.gstAdjusted ? `GST ${formatCurrencyAmount(amounts.tax, inv.currency)}` : "no GST adjustment"} = ${formatCurrencyAmount(amounts.total, inv.currency)}`,
        `Reason: ${CREDIT_REASON_LABEL[params.creditReason]}${params.reason ? ` — ${params.reason}` : ""}`,
        ...(amounts.gstAdjusted ? [] : ["Past the GST credit-note cut-off: the invoice balance drops but output GST isn't reduced."]),
      ],
      effect: `Issues a numbered credit note for FY ${amounts.financialYear}. It reduces what ${who} owes and shows in your GSTR-1 export.`,
      confirmLabel: "Issue credit note",
      tone: "money",
      href: `/dashboard/invoices/${inv.id}`,
    });
  }

  // client.reminders_pause / resume
  const { data: c } = await db.from("clients").select("id, full_name, company_name, reminders_paused").eq("id", entityId).maybeSingle();
  const client = c as { id: string; full_name: string | null; company_name: string | null; reminders_paused: boolean | null } | null;
  if (!client) return { ok: false, error: "That client wasn't found." };
  const pause = action === "client.reminders_pause";
  const name = client.company_name || client.full_name || "Client";
  if (Boolean(client.reminders_paused) === pause) return { ok: false, error: `Reminders for ${name} are already ${pause ? "paused" : "on"}.` };
  return card({
    title: pause ? `Pause reminders for ${name}` : `Resume reminders for ${name}`,
    lines: [name],
    effect: pause ? `No automatic reminder emails to ${name} on any invoice until you turn them back on.` : `Automatic reminders to ${name} resume on your usual schedule.`,
    confirmLabel: pause ? "Pause reminders" : "Resume reminders",
    tone: "neutral",
    href: `/dashboard/clients/${client.id}`,
  });
}
