"use server";

/**
 * Manual payment recording for invoices.
 *
 * This is the freelancer-side counterpart to the public Razorpay verify
 * action used in stackivo_managed. Because UPI payments happen outside
 * Stackivo, only the freelancer can authoritatively say a transfer
 * arrived. They enter the amount, method, reference/proof, and optional
 * notes; we:
 *
 *   1. Verify the invoice belongs to the calling user.
 *   2. Record the cash + any TDS the client deducted through
 *      `recordInvoicePayment` (ledger row + status from the ledger).
 *   3. Insert an `invoice_manual_confirmations` audit row.
 *   4. Generate the receipt and email it to the client.
 *
 * Settled = cash + TDS >= total. If the invoice is already settled we return
 * `{ ok: true, alreadyPaid: true }` without writing anything.
 *
 * No Razorpay round-trip happens here. Stackivo cannot verify that the
 * UPI transfer actually occurred — we are deliberately trusting the
 * freelancer's confirmation, which is the explicit design of this flow.
 */

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { AUTH_LOGIN_ROUTE } from "@/features/auth/routes";
import { sendInvoiceReceipt } from "./receipt-email";
import { issueReceiptForPayment, loadSettlement, recordInvoicePayment } from "./record-payment";

export type ManualPaymentResult =
  | {
      ok: true;
      alreadyPaid: boolean;
      receiptNumber: string;
      status: "paid" | "partially_paid";
    }
  | { ok: false; error: string };

const manualSchema = z.object({
  invoiceId: z.string().uuid("Invalid invoice."),
  // Cash received. 0 is allowed when only recording TDS the client deducted.
  amount: z.coerce.number().min(0).optional(),
  // TDS the client deducted with this payment (Track 1.2).
  tdsAmount: z.coerce.number().min(0).optional(),
  receivedAmount: z.coerce.number().positive().optional(),
  receivedCurrency: z.string().trim().min(3).max(3).optional(),
  method: z
    .enum(["upi", "bank", "wire", "wise", "paypal", "stripe", "cash", "other"])
    .default("upi"),
  // Optional UPI reference / UTR. Trimmed; empty becomes null.
  reference: z.string().trim().max(120).optional().nullable(),
  proofUrl: z.string().trim().url().max(500).optional().nullable(),
  // When the money actually arrived; defaults to now. The freelancer can
  // backdate to match their bank statement.
  paidAt: z.string().datetime().optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

async function requireUserId(): Promise<string> {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(AUTH_LOGIN_ROUTE);
  return user.id;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export async function markInvoicePaidManuallyAction(
  _prev: ManualPaymentResult | undefined,
  formData: FormData,
): Promise<ManualPaymentResult> {
  const parsed = manualSchema.safeParse({
    invoiceId: formData.get("invoiceId"),
    amount: formData.get("amount") || undefined,
    tdsAmount: formData.get("tdsAmount") || undefined,
    receivedAmount: formData.get("receivedAmount") || undefined,
    receivedCurrency: formData.get("receivedCurrency") || undefined,
    method: formData.get("method") || "upi",
    reference: formData.get("reference") || null,
    proofUrl: formData.get("proofUrl") || null,
    paidAt: formData.get("paidAt") || undefined,
    notes: formData.get("notes") || null,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.flatten().formErrors[0] ?? "Invalid input.",
    };
  }

  const userId = await requireUserId();
  const admin = getAdminSupabase();

  // --- 1. Ownership + state checks ------------------------------------
  const loaded = await loadSettlement(admin, parsed.data.invoiceId);
  if (!loaded) return { ok: false, error: "Invoice not found." };
  const { invoice, settlement } = loaded;
  if (invoice.user_id !== userId) {
    return { ok: false, error: "You don't own this invoice." };
  }
  if (settlement.total <= 0) {
    return { ok: false, error: "This invoice has no amount due." };
  }
  if (settlement.settled) {
    return { ok: true, alreadyPaid: true, receiptNumber: "", status: "paid" };
  }

  const tds = round2(parsed.data.tdsAmount ?? 0);
  // No amount entered → the rest of the balance after this TDS.
  const cash = round2(parsed.data.amount ?? Math.max(0, settlement.balance - tds));
  const paidAtIso = parsed.data.paidAt ?? new Date().toISOString();

  // --- 2. Ledger + invoice status --------------------------------------
  const recorded = await recordInvoicePayment({
    invoiceId: invoice.id,
    source: "manual",
    method: parsed.data.method,
    cashAmount: cash,
    tds,
    paidAt: paidAtIso,
    reference: parsed.data.reference ?? null,
    receivedAmount: parsed.data.receivedAmount,
    receivedCurrency: parsed.data.receivedCurrency,
    proofUrl: parsed.data.proofUrl ?? null,
    notes: parsed.data.notes ?? null,
    paymentMethodUsed: "upi_manual",
    rejectOverpayment: true,
  });
  if (!recorded.ok) return { ok: false, error: recorded.error };
  if (recorded.duplicate) {
    return { ok: true, alreadyPaid: true, receiptNumber: "", status: "paid" };
  }
  const { after } = recorded;
  const isFullyPaid = after.settled;
  const nextStatus = isFullyPaid ? "paid" : "partially_paid";

  // --- 3. Audit row (manual confirmation) -----------------------------
  await admin.from("invoice_manual_confirmations").insert({
    invoice_id: invoice.id,
    user_id: userId,
    confirmed_by_user_id: userId,
    amount: cash,
    currency: invoice.currency,
    paid_at: paidAtIso,
    reference: parsed.data.reference ?? null,
    notes: [parsed.data.notes, tds > 0 ? `TDS recorded: ${tds.toFixed(2)}` : null].filter(Boolean).join(" · ") || null,
  } as never);

  // --- 4. Receipt (cash only; TDS noted) -------------------------------
  let receiptNumber = "";
  let payerEmail: string | null = null;
  let payerName: string | null = null;
  try {
    const issued = await issueReceiptForPayment({
      invoice,
      ledgerId: recorded.ledgerId,
      paymentMethod: "upi_manual",
      cashAmount: cash,
      tdsAmount: tds,
      paidAt: paidAtIso,
      reference: parsed.data.reference ?? `manual-${invoice.id.slice(0, 8)}-${Date.now()}`,
      notes: parsed.data.notes ?? null,
    });
    ({ receiptNumber, payerEmail, payerName } = issued);
  } catch (err) {
    // The payment IS recorded; only the receipt failed. Say so plainly.
    console.error("[manual-payment] receipt failed", err);
    revalidatePath(`/dashboard/invoices/${invoice.id}`);
    return {
      ok: false,
      error: "Payment recorded, but the receipt could not be generated. Try again from the invoice page.",
    };
  }

  // Activity + notification
  const what = cash > 0 && tds > 0 ? "Payment and TDS" : cash > 0 ? "Payment" : "TDS";
  await admin.from("activity_events").insert({
    user_id: userId,
    kind: isFullyPaid ? "invoice_paid" : "invoice_partially_paid",
    entity_type: "invoice",
    entity_id: invoice.id,
    title: isFullyPaid
      ? `Invoice ${invoice.invoice_number} marked paid`
      : `${what} recorded for ${invoice.invoice_number}`,
    metadata: {
      via: "manual",
      method: parsed.data.method,
      reference: parsed.data.reference ?? null,
      proofUrl: parsed.data.proofUrl ?? null,
      amount: cash,
      tdsAmount: tds,
      currency: invoice.currency,
      receivedAmount: parsed.data.receivedAmount ?? cash,
      receivedCurrency: parsed.data.receivedCurrency ?? invoice.currency,
      balance: after.balance,
    },
  } as never);

  await admin.from("notifications").insert({
    user_id: userId,
    type: isFullyPaid ? "invoice_paid" : "invoice_partially_paid",
    title: isFullyPaid
      ? `Invoice ${invoice.invoice_number} marked paid`
      : `${what} recorded for ${invoice.invoice_number}`,
    message: receiptNumber
      ? isFullyPaid
        ? `Receipt ${receiptNumber} generated and emailed.`
        : `Receipt ${receiptNumber} generated for a partial payment.`
      : `TDS recorded. Collect the Form 16A certificate from the client.`,
  } as never);

  // --- 5. Receipt email (fire-and-forget) -----------------------------
  if (payerEmail && receiptNumber) {
    void sendInvoiceReceipt({
      invoiceId: invoice.id,
      toEmail: payerEmail,
      toName: payerName,
    });
  }

  revalidatePath("/dashboard/invoices");
  revalidatePath(`/dashboard/invoices/${invoice.id}`);

  return { ok: true, alreadyPaid: false, receiptNumber, status: nextStatus };
}
