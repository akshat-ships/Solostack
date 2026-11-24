import "server-only";

/**
 * Shared tail for every ONLINE invoice payment: Razorpay checkout verify,
 * the Razorpay webhook backstop, and UPI Smart Collect.
 *
 * Records the cash that was ACTUALLY captured (not the invoice total), infers
 * the TDS a TDS-deducting client held back when they paid the full net, then
 * issues the receipt, activity, notification and receipt email — once. A
 * second call for the same gateway payment id is a no-op (unique index).
 */

import { getAdminSupabase } from "@/lib/supabase/admin";
import { formatCurrencyAmount } from "@/lib/format";
import { issueReceiptForPayment, recordInvoicePayment } from "./record-payment";
import { sendInvoiceReceipt } from "./receipt-email";

export interface GatewayPaymentInput {
  invoiceId: string;
  /** Razorpay payment id (pay_…). Dedupe key. */
  paymentId: string;
  /** Captured amount in PAISE, as Razorpay reports it. */
  amountPaise: number;
  currency: string;
  paidAt: string;
  via: "stackivo_managed" | "upi_smart";
  /** Where this call came from, for the activity trail. */
  origin: "checkout_verify" | "webhook_backstop" | "smart_collect";
  orderId?: string | null;
}

export type GatewayPaymentResult =
  | { ok: true; duplicate: boolean; settled: boolean; balance: number }
  | { ok: false; error: string };

export async function settleGatewayPayment(input: GatewayPaymentInput): Promise<GatewayPaymentResult> {
  const cash = Math.round(input.amountPaise) / 100;
  if (!(cash > 0)) return { ok: false, error: "Payment amount is zero." };

  const recorded = await recordInvoicePayment({
    invoiceId: input.invoiceId,
    source: "razorpay",
    method: input.via === "upi_smart" ? "upi" : "razorpay",
    cashAmount: cash,
    tds: "infer",
    paidAt: input.paidAt,
    reference: input.paymentId,
    receivedAmount: cash,
    receivedCurrency: input.currency,
    paymentMethodUsed: input.via,
    metadata: { origin: input.origin, order_id: input.orderId ?? null },
  });
  if (!recorded.ok) return recorded;
  if (recorded.duplicate) {
    return { ok: true, duplicate: true, settled: recorded.after.settled, balance: recorded.after.balance };
  }

  const { invoice, after } = recorded;
  const admin = getAdminSupabase();

  let receiptNumber = "";
  let payerEmail: string | null = null;
  let payerName: string | null = null;
  try {
    ({ receiptNumber, payerEmail, payerName } = await issueReceiptForPayment({
      invoice,
      ledgerId: recorded.ledgerId,
      paymentMethod: input.via,
      cashAmount: cash,
      tdsAmount: recorded.tdsRecorded,
      paidAt: input.paidAt,
      reference: input.paymentId,
    }));
  } catch (err) {
    // The payment is recorded; a receipt can be regenerated. Don't fail the payer.
    console.error("[gateway-settlement] receipt failed", err);
  }

  const amountText = formatCurrencyAmount(cash, invoice.currency);
  const overpaid = recorded.before.settled;
  const title = overpaid
    ? `Extra payment on ${invoice.invoice_number}`
    : after.settled
      ? `Invoice ${invoice.invoice_number} paid`
      : `Part-payment on ${invoice.invoice_number}`;
  const tdsText =
    recorded.tdsRecorded > 0
      ? ` The client held back ${formatCurrencyAmount(recorded.tdsRecorded, invoice.currency)} as TDS — collect their Form 16A.`
      : "";
  const message = overpaid
    ? `${amountText} received after the invoice was already settled. Check whether a refund is due.`
    : after.settled
      ? `Your client paid ${amountText}.${tdsText} Payout to your bank in 1-2 business days.`
      : `Your client paid ${amountText}. ${formatCurrencyAmount(after.balance, invoice.currency)} is still due.`;

  await admin.from("activity_events").insert({
    user_id: invoice.user_id,
    kind: after.settled ? "invoice_paid" : "invoice_partially_paid",
    entity_type: "invoice",
    entity_id: invoice.id,
    title,
    metadata: {
      via: input.via,
      origin: input.origin,
      payment_id: input.paymentId,
      amount: cash,
      tdsAmount: recorded.tdsRecorded,
      currency: invoice.currency,
      balance: after.balance,
      receiptNumber: receiptNumber || null,
    },
  } as never);
  await admin.from("notifications").insert({
    user_id: invoice.user_id,
    type: after.settled ? "invoice_paid" : "invoice_partially_paid",
    title,
    message,
  } as never);

  if (payerEmail && receiptNumber) {
    void sendInvoiceReceipt({ invoiceId: invoice.id, toEmail: payerEmail, toName: payerName });
  }

  return { ok: true, duplicate: false, settled: after.settled, balance: after.balance };
}
