import "server-only";

/**
 * Payment schedule I/O (Track 2.4).
 *
 * raiseMilestoneInvoice is the one way a milestone becomes an invoice —
 * from the client accepting (deposit) or the freelancer's "Invoice now".
 * It claims the milestone first (invoiced_at as a lock) so a double click
 * or a repeated accept can't bill the same milestone twice.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { istDateOf } from "@/features/compliance/msme/claim";
import { createInvoiceAsService } from "@/features/invoices/create-service";
import { emailInvoiceAsService } from "@/features/invoices/service-delivery";
import type { Database, PaymentMilestoneRow, ProposalRow } from "@/lib/supabase/types";
import { computeSchedule, milestoneLineDescription, type ScheduleRow } from "./schedule";

type Db = SupabaseClient<Database>;

export interface MilestoneView {
  id: string;
  position: number;
  label: string;
  kind: "percent" | "fixed" | "balance";
  value: number | null;
  onAcceptance: boolean;
  amount: number;
  share: number;
  /** Amount is frozen (client accepted). */
  frozen: boolean;
  status: "scheduled" | "invoiced" | "cancelled";
  invoice: { id: string; number: string; status: string; total: number; token: string | null } | null;
}

export function toScheduleRow(m: PaymentMilestoneRow): ScheduleRow {
  return {
    position: m.position,
    label: m.label,
    kind: m.is_balance ? "balance" : m.percent !== null ? "percent" : "fixed",
    value: m.is_balance ? null : Number(m.percent ?? m.fixed_amount),
    onAcceptance: m.on_acceptance,
  };
}

/** Schedule rows for a proposal with amounts, using `db` (RLS client, or admin after an access check). */
export async function loadSchedule(db: Db, proposalId: string, subtotal: number): Promise<MilestoneView[]> {
  const { data } = await db.from("payment_milestones").select("*").eq("proposal_id", proposalId).order("position");
  const rows = (data as PaymentMilestoneRow[] | null) ?? [];
  if (!rows.length) return [];
  const computed = computeSchedule(rows.map(toScheduleRow), subtotal);
  const invoiceIds = rows.map((r) => r.invoice_id).filter((x): x is string => Boolean(x));
  const { data: invs } = invoiceIds.length
    ? await db.from("invoices").select("id, invoice_number, status, total_amount, public_token").in("id", invoiceIds)
    : { data: [] };
  const byId = new Map(
    ((invs as Array<{ id: string; invoice_number: string; status: string; total_amount: number; public_token: string | null }> | null) ?? []).map((i) => [i.id, i]),
  );
  return rows.map((m, i) => {
    const c = computed[i]!;
    const frozen = m.amount !== null;
    const amount = frozen ? Number(m.amount) : c.amount;
    const inv = m.invoice_id ? byId.get(m.invoice_id) : undefined;
    return {
      id: m.id,
      position: m.position,
      label: m.label,
      kind: c.kind,
      value: c.value,
      onAcceptance: m.on_acceptance,
      amount,
      share: subtotal > 0 ? Math.round((amount / subtotal) * 10000) / 100 : c.share,
      frozen,
      status: m.status,
      invoice: inv
        ? { id: inv.id, number: inv.invoice_number, status: inv.status, total: Number(inv.total_amount), token: inv.public_token }
        : null,
    };
  });
}

/** A schedule the client can be shown: nothing negative, balance left over. */
export function scheduleAddsUp(views: MilestoneView[]): boolean {
  return views.length > 0 && views.every((v) => v.amount >= 0) && (views[views.length - 1]!.frozen || views[views.length - 1]!.amount >= 1);
}

/** Freeze every row's amount against the proposal's current subtotal (idempotent). */
export async function freezeScheduleAmounts(admin: Db, proposalId: string, subtotal: number): Promise<void> {
  const { data } = await admin.from("payment_milestones").select("*").eq("proposal_id", proposalId).order("position");
  const rows = (data as PaymentMilestoneRow[] | null) ?? [];
  if (!rows.length || rows.every((r) => r.amount !== null)) return;
  const computed = computeSchedule(rows.map(toScheduleRow), subtotal);
  // Never freeze a schedule that no longer adds up (fixed amounts above a reduced subtotal).
  if (computed.some((c) => c.amount < 0)) return;
  for (const [i, m] of rows.entries()) {
    if (m.amount !== null) continue;
    await admin.from("payment_milestones").update({ amount: computed[i]!.amount } as never).eq("id", m.id).is("amount", null);
  }
}

export type RaiseResult =
  | { ok: true; invoiceId: string; invoiceNumber: string; token: string | null; emailed: boolean; emailError?: string }
  | { ok: false; error: string };

export async function raiseMilestoneInvoice(args: { milestoneId: string; via: "acceptance" | "manual" }): Promise<RaiseResult> {
  const admin = getAdminSupabase();
  const { data: mRow } = await admin.from("payment_milestones").select("*").eq("id", args.milestoneId).maybeSingle();
  const milestone = mRow as PaymentMilestoneRow | null;
  if (!milestone) return { ok: false, error: "Payment not found." };

  const { data: pRow } = await admin
    .from("proposals")
    .select("id, user_id, organization_id, client_id, project_id, title, status, currency, subtotal, terms")
    .eq("id", milestone.proposal_id)
    .maybeSingle();
  const proposal = pRow as (Pick<ProposalRow, "id" | "user_id" | "client_id" | "project_id" | "title" | "status" | "currency" | "subtotal" | "terms"> & { organization_id: string }) | null;
  if (!proposal) return { ok: false, error: "Proposal not found." };
  if (!["accepted", "converted"].includes(proposal.status)) {
    return { ok: false, error: "The client hasn't accepted this proposal yet." };
  }
  if (!proposal.client_id) return { ok: false, error: "Add a client to the proposal first." };

  // A milestone whose invoice was cancelled can be raised again.
  if (milestone.status === "invoiced" && milestone.invoice_id) {
    const { data: inv } = await admin.from("invoices").select("status").eq("id", milestone.invoice_id).maybeSingle();
    if ((inv as { status?: string } | null)?.status !== "cancelled") return { ok: false, error: "This payment is already invoiced." };
    await admin
      .from("payment_milestones")
      .update({ status: "scheduled", invoice_id: null, invoiced_at: null } as never)
      .eq("id", milestone.id)
      .eq("invoice_id", milestone.invoice_id);
  } else if (milestone.status !== "scheduled") {
    return { ok: false, error: "This payment was cancelled." };
  }

  // Claim it. invoiced_at doubles as the lock while the invoice is created.
  const { data: claimed } = await admin
    .from("payment_milestones")
    .update({ invoiced_at: new Date().toISOString() } as never)
    .eq("id", milestone.id)
    .eq("status", "scheduled")
    // A lock older than 5 minutes is from a run that died midway.
    .or(`invoiced_at.is.null,invoiced_at.lt.${new Date(Date.now() - 5 * 60_000).toISOString()}`)
    .select("id");
  if (!claimed || claimed.length === 0) return { ok: false, error: "This payment is already being invoiced." };
  const release = () =>
    admin.from("payment_milestones").update({ invoiced_at: null } as never).eq("id", milestone.id).eq("status", "scheduled");

  try {
    const subtotal = Number(proposal.subtotal) || 0;
    await freezeScheduleAmounts(admin, proposal.id, subtotal);
    const schedule = await loadSchedule(admin, proposal.id, subtotal);
    if (!scheduleAddsUp(schedule)) {
      await release();
      return { ok: false, error: "The payment schedule no longer adds up to the proposal total — fix it on the proposal first." };
    }
    const me = schedule.find((s) => s.id === milestone.id);
    if (!me || !(me.amount > 0)) {
      await release();
      return { ok: false, error: "This payment's amount is zero." };
    }

    const { data: prof } = await admin
      .from("user_profiles")
      .select("invoice_default_due_days, invoice_default_hsn_sac, invoice_default_terms, invoice_default_gst_rate")
      .eq("id", proposal.user_id)
      .maybeSingle();
    const profile = prof as {
      invoice_default_due_days?: number | null;
      invoice_default_hsn_sac?: string | null;
      invoice_default_terms?: string | null;
      invoice_default_gst_rate?: number | null;
    } | null;
    const today = istDateOf();
    // A deposit is due now; other milestones get the usual payment terms.
    const dueDays = args.via === "acceptance" ? Math.min(3, profile?.invoice_default_due_days ?? 3) : (profile?.invoice_default_due_days ?? 7);
    const due = new Date(`${today}T00:00:00Z`);
    due.setUTCDate(due.getUTCDate() + dueDays);

    const created = await createInvoiceAsService(admin, {
      userId: proposal.user_id,
      organizationId: proposal.organization_id,
      clientId: proposal.client_id,
      projectId: milestone.project_id ?? proposal.project_id ?? null,
      proposalId: proposal.id,
      currency: proposal.currency,
      issueDate: today,
      dueDate: due.toISOString().slice(0, 10),
      status: "sent",
      discount: 0,
      notes: null,
      terms: proposal.terms ?? profile?.invoice_default_terms ?? null,
      hsnSac: profile?.invoice_default_hsn_sac ?? null,
      lines: [
        {
          description: milestoneLineDescription({
            proposalTitle: proposal.title,
            label: me.label,
            position: me.position,
            count: schedule.length,
            share: me.share,
          }),
          quantity: 1,
          unitPrice: me.amount,
          gstRate: profile?.invoice_default_gst_rate ?? 18,
        },
      ],
      activityTitle: `${me.label} invoiced for “${proposal.title}”`,
      activityMetadata: { proposalId: proposal.id, milestoneId: milestone.id, via: args.via },
    });
    if (!created.ok) {
      await release();
      return { ok: false, error: created.error };
    }

    const { error: linkError } = await admin
      .from("payment_milestones")
      .update({ status: "invoiced", invoice_id: created.invoiceId } as never)
      .eq("id", milestone.id);
    if (linkError) {
      // Never leave an invoice the schedule doesn't know about.
      await admin.from("invoices").delete().eq("id", created.invoiceId);
      await release();
      return { ok: false, error: linkError.message };
    }

    const mail = await emailInvoiceAsService({
      invoiceId: created.invoiceId,
      message:
        args.via === "acceptance"
          ? `Thanks for accepting “${proposal.title}”. Here's the ${me.label.toLowerCase()} invoice to get started.`
          : null,
      idempotencyKey: `milestone-invoice:${milestone.id}:${created.invoiceId}`,
    });
    return { ok: true, invoiceId: created.invoiceId, invoiceNumber: created.invoiceNumber, token: mail.token, emailed: mail.ok, emailError: mail.error };
  } catch (err) {
    await release();
    throw err;
  }
}
