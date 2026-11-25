import "server-only";

/**
 * The ONE place an invoice payment is recorded (Track 1.2).
 *
 * Every path — manual "mark paid", Razorpay checkout verify, the Razorpay
 * webhook, UPI Smart Collect — calls this. It writes a ledger row with the
 * cash actually received plus any TDS the client deducted, then recomputes
 * the invoice's status from the ledger. Before this, the online paths marked
 * invoices fully paid with payment_amount = total whatever was received, and
 * wrote no ledger row.
 *
 * Gateway payments are idempotent on the Razorpay payment id (unique index
 * from 0104), so the verify path and the webhook can both call this safely.
 */

import { getAdminSupabase } from "@/lib/supabase/admin";
import type { InvoicePaymentRow, InvoiceRow, PaymentMethodType } from "@/lib/supabase/types";
import { generateReceiptForInvoice } from "./receipts";
import { computeSettlement, inferTdsForOnlinePayment, SETTLEMENT_EPSILON, type Settlement } from "./settlement";

type Admin = ReturnType<typeof getAdminSupabase>;

export interface RecordPaymentInput {
  invoiceId: string;
  source: InvoicePaymentRow["source"];
  method: InvoicePaymentRow["method"];
  /** Cash received, in the invoice currency. May be 0 for a TDS-only entry. */
  cashAmount: number;
  /** TDS deducted with this payment, or "infer" for online payments. */
  tds: number | "infer";
  paidAt: string;
  /** Gateway payment id for razorpay rows (dedupe key), free text otherwise. */
  reference: string | null;
  receivedAmount?: number;
  receivedCurrency?: string;
  proofUrl?: string | null;
  notes?: string | null;
  metadata?: Record<string, unknown>;
  /** Written to invoices.payment_method_used for the summary. */
  paymentMethodUsed?: PaymentMethodType | null;
  /** Reject payments larger than the balance (manual entry). Gateways may overpay. */
  rejectOverpayment?: boolean;
}

export type RecordPaymentResult =
  | {
      ok: true;
      duplicate: boolean;
      before: Settlement;
      after: Settlement;
      /** This call moved the invoice from unsettled to settled. */
      becameSettled: boolean;
      tdsRecorded: number;
      ledgerId: string | null;
      invoice: InvoiceSnapshot;
    }
  | { ok: false; error: string };

export type InvoiceSnapshot = Pick<
  InvoiceRow,
  | "id"
  | "user_id"
  | "client_id"
  | "invoice_number"
  | "currency"
  | "total_amount"
  | "status"
  | "paid_at"
  | "fx_rate_to_inr"
  | "tds_applicable"
  | "tds_expected_amount"
  | "tds_certificate_status"
  | "credited_amount"
>;

const INVOICE_COLUMNS =
  "id, user_id, client_id, invoice_number, currency, total_amount, status, paid_at, fx_rate_to_inr, tds_applicable, tds_expected_amount, tds_certificate_status, credited_amount";

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export async function loadSettlement(
  admin: Admin,
  invoiceId: string,
): Promise<{ invoice: InvoiceSnapshot; settlement: Settlement } | null> {
  const [{ data: invoiceRow }, { data: rows }] = await Promise.all([
    admin.from("invoices").select(INVOICE_COLUMNS).eq("id", invoiceId).maybeSingle(),
    admin.from("invoice_payments").select("amount, tds_amount").eq("invoice_id", invoiceId),
  ]);
  const invoice = invoiceRow as InvoiceSnapshot | null;
  if (!invoice) return null;
  const payments = ((rows as Array<Pick<InvoicePaymentRow, "amount" | "tds_amount">> | null) ?? []).map((r) => ({
    amount: Number(r.amount ?? 0),
    tdsAmount: Number(r.tds_amount ?? 0),
  }));
  return {
    invoice,
    settlement: computeSettlement({
      total: Number(invoice.total_amount),
      payments,
      tdsApplicable: invoice.tds_applicable,
      tdsExpected: Number(invoice.tds_expected_amount ?? 0),
      credited: Number(invoice.credited_amount ?? 0),
    }),
  };
}

export async function recordInvoicePayment(input: RecordPaymentInput): Promise<RecordPaymentResult> {
  const admin = getAdminSupabase();
  const loaded = await loadSettlement(admin, input.invoiceId);
  if (!loaded) return { ok: false, error: "Invoice not found." };
  const { invoice, settlement: before } = loaded;

  if (invoice.status === "cancelled") return { ok: false, error: "This invoice is cancelled." };
  if (before.settled && input.source !== "razorpay") {
    // Already covered by cash + TDS (double click / stale form). Nothing to write.
    // Gateway money is still recorded below (deduped on the payment id) so a
    // client who pays twice shows up as an overpayment to refund, not silence.
    return { ok: true, duplicate: true, before, after: before, becameSettled: false, tdsRecorded: 0, ledgerId: null, invoice };
  }

  const cash = round2(Math.max(0, input.cashAmount));
  let tds =
    input.tds === "infer"
      ? inferTdsForOnlinePayment(before, cash)
      : round2(Math.max(0, input.tds));
  // TDS can never exceed what is left after this cash.
  tds = round2(Math.min(tds, Math.max(0, before.balance - cash)));

  if (cash <= 0 && tds <= 0) return { ok: false, error: "Enter an amount received or TDS deducted." };
  if (input.rejectOverpayment && cash + tds > before.balance + SETTLEMENT_EPSILON) {
    return {
      ok: false,
      error: `This is more than the remaining balance of ${invoice.currency} ${before.balance.toFixed(2)}.`,
    };
  }

  const receivedCurrency = (input.receivedCurrency ?? invoice.currency).toUpperCase();
  const receivedAmount = round2(input.receivedAmount ?? cash);
  const fxRateToInvoice =
    receivedCurrency === invoice.currency || receivedAmount <= 0 || cash <= 0
      ? 1
      : Math.round((cash / receivedAmount) * 1_000_000) / 1_000_000;

  const { data: ledgerRow, error: insertError } = await admin
    .from("invoice_payments")
    .insert({
      invoice_id: invoice.id,
      user_id: invoice.user_id,
      source: input.source,
      method: input.method,
      amount: cash,
      tds_amount: tds,
      currency: invoice.currency,
      received_amount: receivedAmount,
      received_currency: receivedCurrency,
      fx_rate_to_invoice: fxRateToInvoice,
      inr_equivalent:
        invoice.currency === "INR"
          ? cash
          : invoice.fx_rate_to_inr
            ? round2(cash * Number(invoice.fx_rate_to_inr))
            : null,
      paid_at: input.paidAt,
      reference: input.reference,
      proof_url: input.proofUrl ?? null,
      notes: input.notes ?? null,
      metadata: input.metadata ?? {},
    } as never)
    .select("id")
    .single();

  if (insertError) {
    // 23505 on the gateway unique index = this payment is already recorded.
    if (insertError.code === "23505") {
      return { ok: true, duplicate: true, before, after: before, becameSettled: false, tdsRecorded: 0, ledgerId: null, invoice };
    }
    return { ok: false, error: `Could not record the payment: ${insertError.message}` };
  }

  // Recompute from the ledger (includes any concurrent payment).
  const reloaded = await loadSettlement(admin, invoice.id);
  const after = reloaded?.settlement ?? before;

  const certificateStatus =
    after.tdsRecorded > 0 && invoice.tds_certificate_status !== "received"
      ? "pending"
      : invoice.tds_certificate_status;

  await admin
    .from("invoices")
    .update({
      status: after.settled ? "paid" : "partially_paid",
      paid_at: after.settled ? (invoice.paid_at ?? input.paidAt) : null,
      payment_status: after.settled ? "captured" : "partially_paid",
      payment_method: input.method,
      ...(input.paymentMethodUsed ? { payment_method_used: input.paymentMethodUsed } : {}),
      payment_reference: input.reference,
      payment_amount: after.cashReceived,
      payment_recorded_at: input.paidAt,
      tds_deducted_amount: after.tdsRecorded,
      tds_certificate_status: certificateStatus,
    } as never)
    .eq("id", invoice.id)
    .neq("status", "cancelled");

  return {
    ok: true,
    duplicate: false,
    before,
    after,
    becameSettled: !before.settled && after.settled,
    tdsRecorded: tds,
    ledgerId: (ledgerRow as { id: string } | null)?.id ?? null,
    invoice,
  };
}

/**
 * Issue a receipt for the cash in a ledger row and link it. Receipts cover
 * cash only; deducted TDS is noted on the receipt so the client's books match.
 * Idempotent through generateReceiptForInvoice's (invoice, method, reference) check.
 */
export async function issueReceiptForPayment(args: {
  invoice: InvoiceSnapshot;
  ledgerId: string | null;
  paymentMethod: PaymentMethodType;
  cashAmount: number;
  tdsAmount: number;
  paidAt: string;
  reference: string;
  notes?: string | null;
}): Promise<{ receiptNumber: string; payerEmail: string | null; payerName: string | null }> {
  const admin = getAdminSupabase();

  const clientLookup = args.invoice.client_id
    ? await admin.from("clients").select("email, full_name").eq("id", args.invoice.client_id).maybeSingle()
    : null;
  const client = clientLookup?.data as { email?: string | null; full_name?: string | null } | null;
  const payerEmail = client?.email ?? null;
  const payerName = client?.full_name ?? null;

  if (args.cashAmount <= 0) return { receiptNumber: "", payerEmail, payerName };

  const tdsNote =
    args.tdsAmount > 0
      ? `TDS of ${args.invoice.currency} ${args.tdsAmount.toFixed(2)} deducted by the client against this invoice.`
      : null;
  const { receipt } = await generateReceiptForInvoice({
    invoiceId: args.invoice.id,
    userId: args.invoice.user_id,
    paymentMethod: args.paymentMethod,
    amount: args.cashAmount,
    currency: args.invoice.currency,
    paidAt: args.paidAt,
    payerEmail,
    payerName,
    reference: args.reference,
    notes: [args.notes, tdsNote].filter(Boolean).join(" ") || null,
  });
  if (args.ledgerId) {
    await admin
      .from("invoice_payments")
      .update({ receipt_id: receipt.id } as never)
      .eq("id", args.ledgerId);
  }
  return { receiptNumber: receipt.receipt_number, payerEmail, payerName };
}
