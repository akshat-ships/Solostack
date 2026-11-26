"use server";

/**
 * Client reports a payment from the public invoice page (Track 2.1).
 * No login: the invoice's share token is the credential. Rate-limited per
 * IP + token; the claim row is written with the service role.
 */

import { createHash } from "node:crypto";
import { after } from "next/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getSharedInvoice } from "@/features/share/server";
import { getClientIp, paymentClaimLimit } from "@/lib/rate-limit";
import { loadSettlement } from "../record-payment";
import { istDateOf } from "@/features/compliance/msme/claim";
import { formatCurrencyAmount } from "@/lib/format";
import { dispatchDelivery } from "@/features/email/send";
import { renderPaymentClaimEmail } from "@/features/email/templates";
import { getPublicAppUrl } from "@/features/documents/urls";
import { CLAIM_METHODS, checkClaimAgainstInvoice, claimSchema } from "./validate";

export type ClaimSubmitResult = { ok: true } | { ok: false; error: string };

export async function submitPaymentClaimAction(
  token: string,
  _prev: ClaimSubmitResult | undefined,
  formData: FormData,
): Promise<ClaimSubmitResult> {
  const get = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" && v.trim() !== "" ? v : undefined;
  };
  // Honeypot: real people never fill this.
  if (get("website")) return { ok: true };

  const parsed = claimSchema.safeParse({
    amount: get("amount"),
    paidOn: get("paidOn"),
    method: get("method") ?? "upi",
    reference: get("reference"),
    payerName: get("payerName"),
    note: get("note"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form." };

  const ip = await getClientIp();
  const tokenKey = createHash("sha256").update(String(token)).digest("hex").slice(0, 16);
  const limit = await paymentClaimLimit(`${ip}:${tokenKey}`);
  if (!limit.ok) return { ok: false, error: limit.message };

  const shared = await getSharedInvoice(token);
  if (!shared) return { ok: false, error: "This invoice link is no longer valid." };
  const invoice = shared.invoice;

  const admin = getAdminSupabase();
  const [loaded, { count: pending }] = await Promise.all([
    loadSettlement(admin, invoice.id),
    admin
      .from("payment_claims")
      .select("id", { count: "exact", head: true })
      .eq("invoice_id", invoice.id)
      .eq("status", "pending"),
  ]);
  if (!loaded) return { ok: false, error: "This invoice link is no longer valid." };

  const problem = checkClaimAgainstInvoice(
    parsed.data,
    { issueDate: invoice.issue_date, balance: loaded.settlement.balance, status: invoice.status, pendingClaims: pending ?? 0 },
    istDateOf(),
  );
  if (problem) return { ok: false, error: problem };

  const { data: inserted, error } = await admin
    .from("payment_claims")
    .insert({
      invoice_id: invoice.id,
      user_id: invoice.user_id,
      amount: parsed.data.amount,
      currency: invoice.currency,
      paid_on: parsed.data.paidOn,
      method: parsed.data.method,
      reference: parsed.data.reference ?? null,
      payer_name: parsed.data.payerName ?? null,
      note: parsed.data.note ?? null,
    } as never)
    .select("id, organization_id")
    .single();
  if (error) {
    if (error.code === "23505") return { ok: false, error: "You've already reported this payment. The sender will confirm it soon." };
    return { ok: false, error: "Couldn't send your report. Please try again." };
  }
  const claim = inserted as { id: string; organization_id: string | null };

  // Tell the freelancer — in-app and by email — after replying. The client
  // was waiting ~10s for this plus a full re-render of the pay page
  // (revalidatePath on a force-dynamic page did nothing useful).
  after(async () => {
    // Tell the freelancer — in-app and by email.
    const amountFormatted = formatCurrencyAmount(parsed.data.amount, invoice.currency);
    const { data: clientRow } = invoice.client_id
      ? await admin.from("clients").select("full_name, business_name").eq("id", invoice.client_id).maybeSingle()
      : { data: null };
    const clientName =
      (clientRow as { business_name?: string | null; full_name?: string | null } | null)?.business_name ||
      (clientRow as { full_name?: string | null } | null)?.full_name ||
      parsed.data.payerName ||
      "Your client";

    await admin.from("notifications").insert({
      user_id: invoice.user_id,
      ...(claim.organization_id ? { organization_id: claim.organization_id } : {}),
      type: "payment_claim",
      title: `${clientName} says they paid ${amountFormatted}`,
      message: `Invoice ${invoice.invoice_number}${parsed.data.reference ? ` · ref ${parsed.data.reference}` : ""}. Confirm it once you see the money.`,
      entity_type: "invoice",
      entity_id: invoice.id,
    } as never);

    const { data: owner } = await admin.from("user_profiles").select("email, full_name").eq("id", invoice.user_id).maybeSingle();
    const ownerEmail = (owner as { email?: string | null } | null)?.email;
    if (ownerEmail) {
      const rendered = renderPaymentClaimEmail({
        invoiceNumber: invoice.invoice_number,
        clientName,
        amountFormatted,
        paidOn: parsed.data.paidOn,
        methodLabel: CLAIM_METHODS.find((m) => m.value === parsed.data.method)?.label ?? parsed.data.method,
        reference: parsed.data.reference ?? null,
        payerName: parsed.data.payerName ?? null,
        note: parsed.data.note ?? null,
        dashboardUrl: `${getPublicAppUrl()}/dashboard/invoices/${invoice.id}`,
      });
      await dispatchDelivery({
        userId: invoice.user_id,
        kind: "payment_claim",
        entityType: "invoice",
        entityId: invoice.id,
        senderType: "billing",
        to: { email: ownerEmail, name: (owner as { full_name?: string | null } | null)?.full_name ?? undefined },
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        metadata: { invoiceId: invoice.id, claimId: claim.id },
        tags: ["payment_claim", "billing"],
        idempotencyKey: `payment-claim:${claim.id}`,
      }).catch(() => undefined);
    }
  });

  return { ok: true };
}
