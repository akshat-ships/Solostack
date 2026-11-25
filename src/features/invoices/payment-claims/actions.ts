"use server";

/**
 * Freelancer confirms or rejects a client's "I've paid" report (Track 2.1).
 * Confirming records the payment through the one ledger path
 * (recordInvoicePayment), issues the receipt and emails it.
 */

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSupabase } from "@/lib/supabase/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getCurrentOrgRole } from "@/features/organizations/server-context";
import type { PaymentClaimRow } from "@/lib/supabase/types";
import { issueReceiptForPayment, recordInvoicePayment } from "../record-payment";
import { sendInvoiceReceipt } from "../receipt-email";
import { dispatchDelivery } from "@/features/email/send";
import { renderPaymentClaimRejectedEmail } from "@/features/email/templates";
import { getInvoiceShareUrl } from "@/features/documents/urls";
import { formatCurrencyAmount } from "@/lib/format";

export type ClaimDecisionResult = { ok: true; message: string } | { ok: false; error: string };

const METHOD_TO_LEDGER: Record<PaymentClaimRow["method"], "upi" | "bank" | "cash" | "other"> = {
  upi: "upi",
  bank_transfer: "bank",
  cheque: "other",
  cash: "cash",
  card: "other",
  other: "other",
};

async function loadClaimForDecision(claimId: string) {
  const role = await getCurrentOrgRole();
  if (role !== "owner" && role !== "admin" && role !== "member") {
    return { error: "You don't have permission to record payments here." } as const;
  }
  const raw = await getServerSupabase();
  const {
    data: { user },
  } = await raw.auth.getUser();
  if (!user) return { error: "Please sign in again." } as const;
  // RLS: only claims in the caller's active org are visible.
  const { data } = await asOrgClient(raw).from("payment_claims").select("*").eq("id", claimId).maybeSingle();
  const claim = data as PaymentClaimRow | null;
  if (!claim) return { error: "Report not found." } as const;
  if (claim.status !== "pending") return { error: "This report has already been handled." } as const;
  return { claim, userId: user.id, raw } as const;
}

const confirmSchema = z.object({
  claimId: z.string().uuid(),
  amount: z.coerce.number().positive().max(1e10).optional(),
  tdsAmount: z.coerce.number().min(0).max(1e10).optional(),
});

export async function confirmPaymentClaimAction(
  _prev: ClaimDecisionResult | undefined,
  formData: FormData,
): Promise<ClaimDecisionResult> {
  const parsed = confirmSchema.safeParse({
    claimId: formData.get("claimId"),
    amount: formData.get("amount") || undefined,
    tdsAmount: formData.get("tdsAmount") || undefined,
  });
  if (!parsed.success) return { ok: false, error: "Invalid input." };
  const loaded = await loadClaimForDecision(parsed.data.claimId);
  if ("error" in loaded) return { ok: false, error: loaded.error as string };
  const { claim, userId } = loaded;

  const admin = getAdminSupabase();
  // Lock the claim first so a double tap can't record the payment twice.
  const { data: locked } = await admin
    .from("payment_claims")
    .update({ status: "confirmed", decided_at: new Date().toISOString(), decided_by: userId } as never)
    .eq("id", claim.id)
    .eq("status", "pending")
    .select("id");
  if (!locked || locked.length === 0) return { ok: false, error: "This report has already been handled." };

  const cash = parsed.data.amount ?? Number(claim.amount);
  const paidAt = `${claim.paid_on}T12:00:00+05:30`;
  const recorded = await recordInvoicePayment({
    invoiceId: claim.invoice_id,
    source: "manual",
    method: METHOD_TO_LEDGER[claim.method],
    cashAmount: cash,
    tds: parsed.data.tdsAmount ?? "infer",
    paidAt: new Date(paidAt).toISOString(),
    reference: claim.reference,
    notes: `Reported by client${claim.payer_name ? ` (${claim.payer_name})` : ""}${claim.note ? `: ${claim.note}` : ""}`.slice(0, 500),
    metadata: { claimId: claim.id },
    paymentMethodUsed: "upi_manual",
  });
  if (!recorded.ok) {
    await admin
      .from("payment_claims")
      .update({ status: "pending", decided_at: null, decided_by: null } as never)
      .eq("id", claim.id);
    return { ok: false, error: recorded.error };
  }
  await admin.from("payment_claims").update({ ledger_id: recorded.ledgerId } as never).eq("id", claim.id);

  if (!recorded.duplicate) {
    try {
      const issued = await issueReceiptForPayment({
        invoice: recorded.invoice,
        ledgerId: recorded.ledgerId,
        paymentMethod: "upi_manual",
        cashAmount: cash,
        tdsAmount: recorded.tdsRecorded,
        paidAt: new Date(paidAt).toISOString(),
        reference: claim.reference ?? `claim-${claim.id.slice(0, 8)}`,
      });
      if (issued.payerEmail && issued.receiptNumber) {
        void sendInvoiceReceipt({ invoiceId: claim.invoice_id, toEmail: issued.payerEmail, toName: issued.payerName });
      }
    } catch (err) {
      console.error("[payment-claims] receipt failed", err);
    }
  }

  await admin.from("activity_events").insert({
    user_id: userId,
    kind: recorded.after.settled ? "invoice_paid" : "invoice_partially_paid",
    entity_type: "invoice",
    entity_id: claim.invoice_id,
    title: `Client-reported payment of ${formatCurrencyAmount(cash, claim.currency)} confirmed`,
    metadata: { claimId: claim.id, reference: claim.reference, tdsAmount: recorded.tdsRecorded },
  } as never);

  revalidatePath(`/dashboard/invoices/${claim.invoice_id}`);
  revalidatePath("/dashboard/invoices");
  return {
    ok: true,
    message: recorded.after.settled ? "Payment confirmed — invoice paid and receipt sent." : "Payment confirmed — part-paid.",
  };
}

const rejectSchema = z.object({
  claimId: z.string().uuid(),
  reason: z.string().trim().max(300).optional(),
  notifyClient: z.enum(["true", "false"]).default("true"),
});

export async function rejectPaymentClaimAction(
  _prev: ClaimDecisionResult | undefined,
  formData: FormData,
): Promise<ClaimDecisionResult> {
  const parsed = rejectSchema.safeParse({
    claimId: formData.get("claimId"),
    reason: formData.get("reason") || undefined,
    notifyClient: formData.get("notifyClient") || "true",
  });
  if (!parsed.success) return { ok: false, error: "Invalid input." };
  const loaded = await loadClaimForDecision(parsed.data.claimId);
  if ("error" in loaded) return { ok: false, error: loaded.error as string };
  const { claim, userId } = loaded;

  const admin = getAdminSupabase();
  const { data: updated } = await admin
    .from("payment_claims")
    .update({
      status: "rejected",
      decided_at: new Date().toISOString(),
      decided_by: userId,
      reject_reason: parsed.data.reason ?? null,
    } as never)
    .eq("id", claim.id)
    .eq("status", "pending")
    .select("id");
  if (!updated || updated.length === 0) return { ok: false, error: "This report has already been handled." };

  if (parsed.data.notifyClient === "true") {
    const { data: inv } = await admin
      .from("invoices")
      .select("invoice_number, public_token, client_id, currency")
      .eq("id", claim.invoice_id)
      .maybeSingle();
    const invoice = inv as { invoice_number: string; public_token: string | null; client_id: string | null; currency: string } | null;
    const [{ data: client }, { data: owner }] = await Promise.all([
      invoice?.client_id
        ? admin.from("clients").select("email, full_name").eq("id", invoice.client_id).maybeSingle()
        : Promise.resolve({ data: null }),
      admin.from("user_profiles").select("business_name, full_name, email").eq("id", claim.user_id).maybeSingle(),
    ]);
    const c = client as { email?: string | null; full_name?: string | null } | null;
    const o = owner as { business_name?: string | null; full_name?: string | null; email?: string | null } | null;
    if (invoice?.public_token && c?.email) {
      const senderName = o?.business_name || o?.full_name || "The sender";
      const rendered = renderPaymentClaimRejectedEmail({
        clientName: c.full_name || "there",
        senderName,
        invoiceNumber: invoice.invoice_number,
        amountFormatted: formatCurrencyAmount(Number(claim.amount), claim.currency),
        reason: parsed.data.reason ?? null,
        publicUrl: getInvoiceShareUrl(invoice.public_token),
      });
      void dispatchDelivery({
        userId: claim.user_id,
        kind: "payment_claim_rejected",
        entityType: "invoice",
        entityId: claim.invoice_id,
        senderType: "billing",
        to: { email: c.email, name: c.full_name ?? undefined },
        replyTo: o?.email ? { email: o.email, name: senderName } : undefined,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        metadata: { claimId: claim.id },
        tags: ["payment_claim", "billing"],
        idempotencyKey: `payment-claim-rejected:${claim.id}`,
      }).catch(() => undefined);
    }
  }

  revalidatePath(`/dashboard/invoices/${claim.invoice_id}`);
  return { ok: true, message: "Report rejected." };
}
