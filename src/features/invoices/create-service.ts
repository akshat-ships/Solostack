import "server-only";

/**
 * Create an invoice with the service-role client (Track 2.4).
 *
 * For paths with no signed-in user: the recurring-invoice cron, and a
 * client accepting a proposal with a deposit. Same rules as invoices made
 * by hand — GST place-of-supply via calculateInvoice, export under LUT,
 * TDS (1.2) and MSME (1.3) snapshots, the org's shared invoice counter.
 * Moved here unchanged from the recurring cron so both paths share it.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { computeInvoiceTds } from "./tds-snapshot";
import { computeInvoiceMsme } from "@/features/compliance/msme/snapshot";
import { advanceInvoiceCounter, nextInvoiceNumber } from "./server";
import { calculateInvoice, formatInvoiceNumber } from "./engine";
import { getFxRateToInr } from "@/features/payments/fx";

export interface ServiceInvoiceInput {
  userId: string;
  organizationId: string;
  clientId: string | null;
  projectId: string | null;
  proposalId?: string | null;
  currency: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  status: "draft" | "sent";
  discount: number;
  notes: string | null;
  terms: string | null;
  hsnSac: string | null;
  lines: Array<{ description: string; quantity: number; unitPrice: number; gstRate: number }>;
  /** Overrides of the org numbering (recurring templates). */
  invoicePrefix?: string | null;
  invoiceNumberPadding?: number | null;
  /** Activity title; activity is written with the service client. */
  activityTitle: string;
  activityMetadata?: Record<string, unknown>;
}

export type ServiceInvoiceResult =
  | { ok: true; invoiceId: string; invoiceNumber: string; total: number; currency: string }
  | { ok: false; error: string };

export async function createInvoiceAsService(
  admin: SupabaseClient<Database>,
  input: ServiceInvoiceInput,
): Promise<ServiceInvoiceResult> {
  const { data: sellerRow } = await admin
    .from("user_profiles")
    .select("gst_registered, state_code, invoice_prefix, invoice_next_number, invoice_number_padding, default_currency, udyam_number, udyam_category")
    .eq("id", input.userId)
    .maybeSingle();
  const seller = sellerRow as {
    gst_registered: boolean;
    state_code: string | null;
    invoice_number_padding: number;
    udyam_number: string | null;
    udyam_category: "micro" | "small" | "medium" | null;
  } | null;
  if (!seller) return { ok: false, error: "Seller profile not found" };

  const { data: clientRow } = input.clientId
    ? await admin
        .from("clients")
        .select("gst_registered, state_code, currency, is_foreign, tds_applicable, tds_kind, tds_rate_override")
        .eq("id", input.clientId)
        .maybeSingle()
    : { data: null };
  const client = clientRow as {
    gst_registered: boolean;
    state_code: string | null;
    currency: string;
    is_foreign: boolean;
    tds_applicable: boolean | null;
    tds_kind: "professional" | "technical" | null;
    tds_rate_override: number | string | null;
  } | null;

  const totals = calculateInvoice({
    lines: input.lines,
    discount: input.discount,
    seller: { gstRegistered: seller.gst_registered, stateCode: seller.state_code },
    client: client
      ? { gstRegistered: client.gst_registered, stateCode: client.state_code, currency: client.currency, isForeign: client.is_foreign }
      : { gstRegistered: false, stateCode: null, currency: input.currency, isForeign: false },
  });

  // Multi-currency / export
  let isForeign = false;
  let currency = input.currency;
  let cgst = totals.cgstAmount;
  let sgst = totals.sgstAmount;
  let igst = totals.igstAmount;
  let gstTotal = totals.taxTotal;
  let grandTotal = totals.total;
  let footerNote = totals.decision.footerNote;
  let fxRate = 1;
  let inrEquivalent: number | null = null;

  if (client?.is_foreign) {
    isForeign = true;
    currency = client.currency;
    cgst = 0;
    sgst = 0;
    igst = 0;
    gstTotal = 0;
    grandTotal = Math.round((totals.subtotal - totals.discount) * 100) / 100;
    footerNote = "Export of services under LUT, without payment of IGST.";
    const rate = await getFxRateToInr(currency);
    if (rate === null) return { ok: false, error: `FX rate unavailable for ${currency}` };
    fxRate = rate;
    inrEquivalent = Math.round(grandTotal * fxRate * 100) / 100;
  } else {
    inrEquivalent = grandTotal;
  }

  // The ORG's counter (shared by all members), with optional overrides.
  const orgNumbering = await nextInvoiceNumber(undefined, { orgId: input.organizationId, client: admin });
  const prefix = input.invoicePrefix ?? orgNumbering.prefix;
  const padding = input.invoiceNumberPadding ?? seller.invoice_number_padding ?? 4;
  const nextNumber = orgNumbering.next;
  const invoiceNumber = formatInvoiceNumber(prefix, nextNumber, padding);

  const tds = computeInvoiceTds({
    client: client
      ? {
          tdsApplicable: client.tds_applicable ?? false,
          tdsKind: client.tds_kind ?? "professional",
          tdsRateOverride: client.tds_rate_override == null ? null : Number(client.tds_rate_override),
        }
      : null,
    isForeign,
    currency,
    issueDate: input.issueDate,
    taxableValue: Math.round((totals.subtotal - totals.discount) * 100) / 100,
    total: grandTotal,
  });

  const msme = computeInvoiceMsme({
    seller: { udyamNumber: seller.udyam_number, udyamCategory: seller.udyam_category },
    clientIsForeign: isForeign,
    hasClient: Boolean(client),
    issueDate: input.issueDate,
    dueDate: input.dueDate,
  });

  const insertRow = {
    ...tds,
    msme_applicable: msme.msme_applicable,
    msme_udyam_number: msme.msme_udyam_number,
    msme_due_date: msme.msme_due_date,
    tds_certificate_status: tds.tds_applicable ? "pending" : "not_applicable",
    user_id: input.userId,
    // Service-role insert: no request org, so set it explicitly or the
    // trigger would file a team org's invoice under the owner's personal org.
    organization_id: input.organizationId,
    client_id: input.clientId,
    project_id: input.projectId,
    proposal_id: input.proposalId ?? null,
    invoice_number: invoiceNumber,
    issue_date: input.issueDate,
    due_date: input.dueDate,
    currency,
    status: input.status,
    sent_at: input.status === "sent" ? new Date().toISOString() : null,
    paid_at: null,
    payment_status: input.status === "sent" ? "pending" : null,
    notes: input.notes,
    terms: input.terms,
    subtotal: totals.subtotal,
    discount_amount: totals.discount,
    cgst_amount: cgst,
    sgst_amount: sgst,
    igst_amount: igst,
    gst_amount: gstTotal,
    total_amount: grandTotal,
    tax_mode: totals.taxMode,
    classification: totals.decision.classification,
    seller_state_code: seller.state_code,
    client_state_code: client?.state_code ?? null,
    footer_note: footerNote,
    hsn_sac: input.hsnSac,
    is_export: isForeign,
    fx_rate_to_inr: fxRate,
    inr_equivalent: inrEquivalent,
    // A SENT invoice is unpaid: no payment amount.
    payment_amount: null,
    payment_recorded_at: null,
  };

  const { data: invoice, error: insertError } = await admin.from("invoices").insert(insertRow as never).select("id").single();
  if (insertError || !invoice) return { ok: false, error: insertError?.message ?? "Failed to create invoice" };
  const invoiceId = (invoice as { id: string }).id;

  // Line items with the service-role client (a request-scoped insert has no
  // session here, and RLS would silently drop the rows).
  if (totals.lines.length > 0) {
    const { error: itemsError } = await admin.from("invoice_items").insert(
      totals.lines.map((l, i) => ({
        invoice_id: invoiceId,
        description: l.description,
        quantity: l.quantity,
        unit_price: l.unitPrice,
        gst_rate: l.gstRate,
        amount: l.amount,
        position: i,
      })) as never,
    );
    if (itemsError) {
      // Don't leave a header-only invoice behind.
      await admin.from("invoices").delete().eq("id", invoiceId);
      return { ok: false, error: `Failed to create line items: ${itemsError.message}` };
    }
  }

  await advanceInvoiceCounter(nextNumber, { orgId: input.organizationId, client: admin });

  // recordActivity() needs a signed-in user, which these paths don't have.
  await admin.from("activity_events").insert({
    user_id: input.userId,
    organization_id: input.organizationId,
    kind: "invoice_created",
    entity_type: "invoice",
    entity_id: invoiceId,
    title: input.activityTitle,
    metadata: { total: grandTotal, currency, ...(input.activityMetadata ?? {}) },
  } as never);

  return { ok: true, invoiceId, invoiceNumber, total: grandTotal, currency };
}
