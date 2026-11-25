"use server";

/** Payment schedule actions for the freelancer (Track 2.4). */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getCurrentOrgRole } from "@/features/organizations/server-context";
import type { PaymentMilestoneRow, ProposalRow } from "@/lib/supabase/types";
import { MAX_MILESTONES, validateSchedule } from "./schedule";
import { raiseMilestoneInvoice } from "./server";

export type ScheduleActionResult = { ok: true; message: string } | { ok: false; error: string };

const EDITABLE = ["draft", "sent", "viewed"];

async function writer() {
  const role = await getCurrentOrgRole();
  if (role !== "owner" && role !== "admin" && role !== "member") return null;
  const raw = await getServerSupabase();
  const {
    data: { user },
  } = await raw.auth.getUser();
  return user ? { userId: user.id, db: asOrgClient(raw) } : null;
}

const rowsSchema = z
  .array(
    z.object({
      label: z.string().max(120),
      kind: z.enum(["percent", "fixed", "balance"]),
      value: z.number().nullable(),
      onAcceptance: z.boolean(),
    }),
  )
  .max(MAX_MILESTONES);

export async function saveScheduleAction(proposalId: string, rows: unknown): Promise<ScheduleActionResult> {
  const w = await writer();
  if (!w) return { ok: false, error: "You don't have permission to change this proposal." };
  if (!z.string().uuid().safeParse(proposalId).success) return { ok: false, error: "Invalid proposal." };
  const parsed = rowsSchema.safeParse(rows);
  if (!parsed.success) return { ok: false, error: "Invalid schedule." };

  // RLS: only proposals in the active org.
  const { data: p } = await w.db.from("proposals").select("id, status, subtotal").eq("id", proposalId).maybeSingle();
  const proposal = p as Pick<ProposalRow, "id" | "status" | "subtotal"> | null;
  if (!proposal) return { ok: false, error: "Proposal not found." };
  if (!EDITABLE.includes(proposal.status)) {
    return { ok: false, error: "The client has already accepted this proposal, so its payment schedule is locked." };
  }
  const v = validateSchedule(parsed.data, Number(proposal.subtotal) || 0);
  if (!v.ok) return v;

  const { data: existing } = await w.db.from("payment_milestones").select("id, invoice_id").eq("proposal_id", proposalId);
  if (((existing as Array<Pick<PaymentMilestoneRow, "id" | "invoice_id">> | null) ?? []).some((m) => m.invoice_id)) {
    return { ok: false, error: "Part of this schedule is already invoiced, so it can't be changed." };
  }
  const { error: delError } = await w.db.from("payment_milestones").delete().eq("proposal_id", proposalId);
  if (delError) return { ok: false, error: delError.message };
  if (v.rows.length) {
    const { error } = await w.db.from("payment_milestones").insert(
      v.rows.map((r) => ({
        user_id: w.userId,
        proposal_id: proposalId,
        position: r.position,
        label: r.label,
        percent: r.kind === "percent" ? r.value : null,
        fixed_amount: r.kind === "fixed" ? r.value : null,
        is_balance: r.kind === "balance",
        on_acceptance: r.onAcceptance,
      })) as never,
    );
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath(`/dashboard/proposals/${proposalId}`);
  return { ok: true, message: v.rows.length ? "Payment schedule saved." : "Payment schedule removed." };
}

export async function raiseMilestoneInvoiceAction(milestoneId: string): Promise<ScheduleActionResult & { invoiceId?: string }> {
  const w = await writer();
  if (!w) return { ok: false, error: "You don't have permission to raise invoices here." };
  if (!z.string().uuid().safeParse(milestoneId).success) return { ok: false, error: "Invalid payment." };
  // Access check through RLS before the service-role work.
  const { data } = await w.db.from("payment_milestones").select("id, proposal_id, project_id").eq("id", milestoneId).maybeSingle();
  const m = data as Pick<PaymentMilestoneRow, "id" | "proposal_id" | "project_id"> | null;
  if (!m) return { ok: false, error: "Payment not found." };

  const res = await raiseMilestoneInvoice({ milestoneId, via: "manual" });
  if (!res.ok) return res;
  revalidatePath(`/dashboard/proposals/${m.proposal_id}`);
  if (m.project_id) revalidatePath(`/dashboard/projects/${m.project_id}`);
  revalidatePath("/dashboard/invoices");
  return {
    ok: true,
    invoiceId: res.invoiceId,
    message: res.emailed
      ? `Invoice ${res.invoiceNumber} sent to the client.`
      : `Invoice ${res.invoiceNumber} raised, but the email didn't go (${res.emailError ?? "unknown"}). Share the link from the invoice page.`,
  };
}
