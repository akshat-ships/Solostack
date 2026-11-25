import "server-only";

/**
 * MSME claim + demand-notice data for one invoice (Track 1.3).
 *
 * The invoice is read through the request client (RLS), so callers only see
 * their own org's invoices. The SELLER is the invoice owner's profile — in a
 * team org that may not be the person viewing.
 */

import { getAdminSupabase } from "@/lib/supabase/admin";
import { getInvoiceShareUrl } from "@/features/documents/urls";
import { formatMoney } from "@/lib/format";
import { computeSettlement } from "@/features/invoices/settlement";
import type { InvoicePaymentRecord, InvoiceRecord } from "@/features/invoices/server";
import { computeMsmeClaim, istDateOf, type MsmeClaim } from "./claim";
import { buildDemandNotice, type DemandNotice } from "./notice";

export interface MsmeInvoiceView {
  claim: MsmeClaim;
  notice: DemandNotice | null;
  clientEmail: string | null;
  /** Overdue past the 45-day mark — Samadhaan is the next step if unpaid. */
  samadhaanReady: boolean;
}

export async function getMsmeInvoiceView(
  invoice: InvoiceRecord,
  payments: InvoicePaymentRecord[],
): Promise<MsmeInvoiceView | null> {
  if (!invoice.msmeApplicable || !invoice.msmeDueDate || !invoice.msmeUdyamNumber) return null;
  if (invoice.status === "cancelled" || invoice.status === "draft") return null;

  const asOf = istDateOf();
  const settlement = computeSettlement({
    total: Number(invoice.totalAmount),
    payments: payments.map((p) => ({ amount: p.amount, tdsAmount: p.tdsAmount })),
    tdsApplicable: invoice.tdsApplicable,
    tdsExpected: invoice.tdsExpectedAmount,
    credited: invoice.creditedAmount,
  });
  const claim = computeMsmeClaim({
    msmeDueDate: invoice.msmeDueDate,
    asOf,
    payments: payments.map((p) => ({ amount: p.amount + p.tdsAmount, paidOn: istDateOf(p.paidAt) })),
    balance: settlement.balance,
  });
  if (claim.interest <= 0) return { claim, notice: null, clientEmail: null, samadhaanReady: false };

  const admin = getAdminSupabase();
  const [{ data: sellerRow }, clientRes] = await Promise.all([
    admin
      .from("user_profiles")
      .select("business_name, legal_name, full_name, gstin, business_email, email, business_phone, address_line1, address_line2, city, postal_code")
      .eq("id", invoice.userId)
      .maybeSingle(),
    invoice.clientId
      ? admin.from("clients").select("full_name, business_name, email, billing_address").eq("id", invoice.clientId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const s = sellerRow as Record<string, string | null> | null;
  const c = clientRes.data as Record<string, string | null> | null;

  const notice = buildDemandNotice({
    asOf,
    currency: invoice.currency,
    formatMoney: (a) => formatMoney(a, invoice.currency),
    seller: {
      name: s?.business_name || s?.legal_name || s?.full_name || "Your business",
      legalName: s?.legal_name ?? null,
      address: [s?.address_line1, s?.address_line2, s?.city, s?.postal_code].filter(Boolean).join(", ") || null,
      gstin: s?.gstin ?? null,
      udyamNumber: invoice.msmeUdyamNumber,
      email: s?.business_email || s?.email || null,
      phone: s?.business_phone ?? null,
    },
    client: {
      name: c?.business_name || c?.full_name || "Client",
      contactName: c?.business_name ? c?.full_name : null,
      address: c?.billing_address ?? null,
    },
    invoice: {
      number: invoice.invoiceNumber,
      issueDate: invoice.issueDate,
      total: Number(invoice.totalAmount),
      received: settlement.cashReceived + settlement.tdsRecorded,
      balance: settlement.balance,
      publicUrl: invoice.publicToken ? getInvoiceShareUrl(invoice.publicToken) : null,
    },
    claim,
  });

  return { claim, notice, clientEmail: c?.email ?? null, samadhaanReady: claim.daysOverdue > 0 };
}

/**
 * One line for an overdue reminder email, when the seller opted in to
 * mentioning MSMED interest. Null when nothing is accruing.
 */
export async function msmeReminderLine(args: {
  invoiceId: string;
  msmeDueDate: string | null;
  udyamNumber: string | null;
  balance: number;
  currency: string;
}): Promise<string | null> {
  if (!args.msmeDueDate || !args.udyamNumber || args.balance <= 0) return null;
  const { data } = await getAdminSupabase()
    .from("invoice_payments")
    .select("amount, tds_amount, paid_at")
    .eq("invoice_id", args.invoiceId);
  const claim = computeMsmeClaim({
    msmeDueDate: args.msmeDueDate,
    asOf: istDateOf(),
    payments: ((data as Array<{ amount: number; tds_amount: number; paid_at: string }> | null) ?? []).map((p) => ({
      amount: Number(p.amount) + Number(p.tds_amount ?? 0),
      paidOn: istDateOf(p.paid_at),
    })),
    balance: args.balance,
  });
  if (claim.interest <= 0) return null;
  return `As a micro/small enterprise registered under the MSMED Act, 2006 (Udyam No. ${args.udyamNumber}), interest under section 16 is accruing on this overdue amount — about ${formatMoney(claim.interest, args.currency)} so far, at ${claim.annualRatePct}% a year compounded monthly. Paying now stops it growing.`;
}
