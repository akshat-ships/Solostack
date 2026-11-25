/**
 * Track 4.3 — the daily money brief. Pure: given today's collections,
 * payment reports, billable milestones and compliance position, decide what
 * the user should do first. Every money item carries an approval-gated
 * action (Track 4.2) — nothing here runs anything.
 */

import { ageReceivables, chaseToday, clientPaymentLag, daysBetween, expectedCash, type OpenInvoice, type PaidHistory } from "@/features/collections/ageing";
import type { MoneyActionRequest } from "./money-action-types";

export type BriefAction =
  | { type: "money"; label: string; request: MoneyActionRequest }
  | { type: "open"; label: string; href: string }
  | { type: "ask"; label: string; prompt: string };

export interface BriefItem {
  id: string;
  kind: "claim" | "milestone" | "msme" | "overdue" | "due_today" | "gst_return" | "gst_frequency" | "doc_errors" | "credit_cutoff" | "tds";
  priority: number;
  title: string;
  detail: string;
  amount: { value: number; currency: string } | null;
  primary: BriefAction;
  secondary: BriefAction | null;
}

export interface MoneyBrief {
  today: string;
  headline: string;
  stats: { outstanding: number; overdue: number; likelyThisWeek: number; stuck: number };
  items: BriefItem[];
  /** True when nothing needs the user today. */
  allClear: boolean;
}

export interface BriefInput {
  today: string;
  open: OpenInvoice[];
  history: PaidHistory[];
  claims: Array<{ claimId: string; invoiceId: string; invoiceNumber: string; client: string; amount: number; currency: string; reference: string | null }>;
  milestones: Array<{ milestoneId: string; label: string; amount: number; currency: string; proposalTitle: string; proposalId: string; client: string }>;
  compliance: {
    gstRegistered: boolean;
    filingFrequencySet: boolean;
    returns: Array<{ form: string; period: string; dueDate: string }>;
    tdsCertificatesPending: number;
    tdsAwaitingAmount: number;
    invoicesWithErrors: number;
    creditNoteCutoff: { forFy: string; date: string } | null;
  } | null;
}

export const BRIEF_LIMIT = 8;

const inrShort = (n: number) => {
  const v = Math.round(n);
  if (v >= 1e7) return `₹${(v / 1e7).toFixed(v % 1e7 === 0 ? 0 : 1)}Cr`;
  if (v >= 1e5) return `₹${(v / 1e5).toFixed(v % 1e5 === 0 ? 0 : 1)}L`;
  return `₹${v.toLocaleString("en-IN")}`;
};
const money = (value: number, currency: string) => (currency === "INR" ? inrShort(value) : `${currency} ${Math.round(value).toLocaleString("en-IN")}`);
const fmtDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const inDays = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

export function buildMoneyBrief(input: BriefInput): MoneyBrief {
  const { today, open } = input;
  const items: BriefItem[] = [];

  for (const c of input.claims.slice(0, 3)) {
    items.push({
      id: `claim:${c.claimId}`,
      kind: "claim",
      priority: 100,
      title: `${c.client} says they paid ${c.invoiceNumber}`,
      detail: c.reference ? `Check your bank for UTR ${c.reference}, then confirm.` : "Check your bank, then confirm.",
      amount: { value: c.amount, currency: c.currency },
      primary: { type: "money", label: "Confirm", request: { action: "payment_claim.confirm", entityId: c.claimId, params: {} } },
      secondary: { type: "open", label: "Check", href: `/dashboard/invoices/${c.invoiceId}` },
    });
  }

  for (const m of input.milestones.slice(0, 3)) {
    items.push({
      id: `milestone:${m.milestoneId}`,
      kind: "milestone",
      priority: 90,
      title: `Bill “${m.label}” — ${m.proposalTitle}`,
      detail: `${m.client} accepted this schedule; this payment isn't invoiced yet.`,
      amount: { value: m.amount, currency: m.currency },
      primary: { type: "money", label: "Invoice now", request: { action: "milestone.invoice", entityId: m.milestoneId, params: {} } },
      secondary: { type: "open", label: "Open", href: `/dashboard/proposals/${m.proposalId}` },
    });
  }

  // Overdue / MSME / due today (payment reports already covered above).
  const chase = chaseToday(open, today, 6).filter((c) => c.reason.kind !== "claim").slice(0, 3);
  chase.forEach((c, i) => {
    const inv = c.invoice;
    const kind = c.reason.kind === "msme" ? "msme" : c.reason.kind === "due_today" ? "due_today" : "overdue";
    items.push({
      id: `chase:${inv.id}`,
      kind,
      priority: (kind === "msme" ? 85 : kind === "overdue" ? 70 : 60) - i * 0.1,
      title: `${inv.clientName} · ${inv.invoiceNumber}`,
      detail: `${c.reason.label}${inv.remindersPaused || inv.clientRemindersPaused ? " · reminders paused" : ""}`,
      amount: { value: inv.outstanding, currency: inv.currency },
      primary: { type: "money", label: "WhatsApp", request: { action: "invoice.whatsapp_reminder", entityId: inv.id, params: {} } },
      secondary: { type: "ask", label: "Draft email", prompt: `Draft a payment reminder email for ${inv.invoiceNumber}` },
    });
  });

  const cmp = input.compliance;
  if (cmp) {
    if (cmp.gstRegistered && !cmp.filingFrequencySet) {
      items.push({
        id: "gst:frequency",
        kind: "gst_frequency",
        priority: 40,
        title: "Set your GST filing frequency",
        detail: "Monthly or quarterly — then Stackivo shows your GSTR-1 and GSTR-3B due dates.",
        amount: null,
        primary: { type: "open", label: "Set it", href: "/dashboard/compliance" },
        secondary: null,
      });
    }
    for (const r of cmp.returns) {
      const d = daysBetween(today, r.dueDate);
      if (d < 0 || d > 7) continue;
      items.push({
        id: `gst:${r.form}:${r.dueDate}`,
        kind: "gst_return",
        priority: d <= 3 ? 80 : 50,
        title: `${r.form} for ${r.period} due ${inDays(d)}`,
        detail: `Due ${fmtDate(r.dueDate)}. Export GSTR-1 from Compliance for you or your CA.`,
        amount: null,
        primary: { type: "open", label: "Compliance", href: "/dashboard/compliance" },
        secondary: null,
      });
    }
    if (cmp.invoicesWithErrors > 0) {
      items.push({
        id: "gst:errors",
        kind: "doc_errors",
        priority: 35,
        title: `${cmp.invoicesWithErrors} invoice${cmp.invoicesWithErrors === 1 ? "" : "s"} fail GST document checks`,
        detail: "Fix them before you file.",
        amount: null,
        primary: { type: "open", label: "Review", href: "/dashboard/compliance" },
        secondary: null,
      });
    }
    if (cmp.creditNoteCutoff) {
      const d = daysBetween(today, cmp.creditNoteCutoff.date);
      if (d >= 0 && d <= 30) {
        items.push({
          id: "gst:credit-cutoff",
          kind: "credit_cutoff",
          priority: d <= 7 ? 55 : 30,
          title: `Credit notes for FY ${cmp.creditNoteCutoff.forFy} close ${inDays(d)}`,
          detail: `After ${fmtDate(cmp.creditNoteCutoff.date)} a credit note can't reduce that year's GST.`,
          amount: null,
          primary: { type: "open", label: "Compliance", href: "/dashboard/compliance" },
          secondary: null,
        });
      }
    }
    if (cmp.tdsCertificatesPending > 0) {
      items.push({
        id: "tds:pending",
        kind: "tds",
        priority: 20,
        title: `${cmp.tdsCertificatesPending} TDS certificate${cmp.tdsCertificatesPending === 1 ? "" : "s"} pending`,
        detail: cmp.tdsAwaitingAmount > 0 ? `${inrShort(cmp.tdsAwaitingAmount)} of TDS you can't prove yet — ask for Form 16A.` : "Ask clients for Form 16A.",
        amount: null,
        primary: { type: "open", label: "TDS register", href: "/dashboard/invoices/tds" },
        secondary: null,
      });
    }
  }

  // Stats (INR only — the brief never converts currencies).
  const inr = ageReceivables(open, today).find((a) => a.currency === "INR");
  const fc = expectedCash(open, clientPaymentLag(input.history), today).find((f) => f.currency === "INR");
  const stats = {
    outstanding: inr?.total ?? 0,
    overdue: inr ? Math.round((inr.total - inr.buckets.current) * 100) / 100 : 0,
    likelyThisWeek: fc?.thisWeek ?? 0,
    stuck: fc?.stuck ?? 0,
  };

  const ranked = items.sort((a, b) => b.priority - a.priority).slice(0, BRIEF_LIMIT);
  const parts: string[] = [];
  if (stats.likelyThisWeek > 0) parts.push(`${inrShort(stats.likelyThisWeek)} likely this week`);
  if (stats.overdue > 0) parts.push(`${inrShort(stats.overdue)} overdue`);
  const headline =
    ranked.length === 0
      ? stats.outstanding > 0
        ? `${inrShort(stats.outstanding)} outstanding — nothing needs you today.`
        : "All clear — nothing outstanding."
      : `${parts.length ? `${parts.join(" · ")} · ` : ""}${ranked.length} thing${ranked.length === 1 ? "" : "s"} to do`;

  return { today, headline, stats, items: ranked, allClear: ranked.length === 0 };
}

export { money as formatBriefAmount };
