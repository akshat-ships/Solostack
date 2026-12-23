import "server-only";
import { istDaysSince } from "@/lib/ist-days";

/**
 * Invoice persistence layer.
 *
 * Reads + writes are RLS-scoped via `getServerSupabase()`. Mutations live
 * in `./actions.ts` which delegate to this module for the heavy lifting
 * around the GST engine + invoice numbering.
 */

import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import type {
  InvoiceItemRow,
  InvoicePaymentRow,
  InvoiceRow,
  InvoiceStatusRow,
  InvoiceTaxMode,
  InvoiceClassificationRow,
} from "@/lib/supabase/types";
import { formatInvoiceNumber } from "./engine";

export interface InvoiceItemRecord {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  gstRate: number;
  amount: number;
  position: number;
}

export interface InvoiceRecord {
  /** Owner (seller) of the invoice. */
  userId: string;
  id: string;
  invoiceNumber: string;
  clientId: string | null;
  projectId: string | null;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatusRow;
  taxMode: InvoiceTaxMode;
  classification: InvoiceClassificationRow;
  currency: string;
  subtotal: number;
  discount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxTotal: number;
  totalAmount: number;
  fxRateToInr: number;
  inrEquivalent: number | null;
  isExport: boolean;
  sellerStateCode: string | null;
  clientStateCode: string | null;
  footerNote: string | null;
  hsnSac: string | null;
  notes: string | null;
  terms: string | null;
  paymentLink: string | null;
  paymentStatus: string | null;
  paymentMethod: string | null;
  paymentReference: string | null;
  paymentAmount: number | null;
  paymentRecordedAt: string | null;
  /** TDS snapshot + tracking (Track 1.2). Amounts are estimates. */
  tdsApplicable: boolean;
  tdsKind: "professional" | "technical" | null;
  tdsRatePct: number | null;
  tdsSection: string | null;
  tdsExpectedAmount: number;
  tdsDeductedAmount: number;
  tdsCertificateStatus: "not_applicable" | "pending" | "received";
  tdsCertificateRef: string | null;
  tdsCertificateReceivedAt: string | null;
  /** MSMED Act snapshot (Track 1.3). */
  msmeApplicable: boolean;
  msmeUdyamNumber: string | null;
  msmeDueDate: string | null;
  /** Issued credit notes against this invoice (Track 1.4). */
  creditedAmount: number;
  /** Reminders (Track 2.2). */
  remindersPaused: boolean;
  reminderLastOffset: number | null;
  reminderLastSentAt: string | null;
  reminderCount: number;
  publicToken: string | null;
  viewedAt: string | null;
  sentAt: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InvoicePaymentRecord {
  id: string;
  invoiceId: string;
  source: InvoicePaymentRow["source"];
  method: InvoicePaymentRow["method"];
  amount: number;
  /** TDS deducted with this payment. */
  tdsAmount: number;
  currency: string;
  receivedAmount: number;
  receivedCurrency: string;
  fxRateToInvoice: number;
  inrEquivalent: number | null;
  paidAt: string;
  reference: string | null;
  proofUrl: string | null;
  notes: string | null;
  receiptId: string | null;
  createdAt: string;
}

/**
 * Compute effective status at read-time.
 * An invoice that is `sent` or `viewed` and whose due_date is in the past
 * is considered `overdue` — no cron required.
 */
function computeEffectiveStatus(row: InvoiceRow): InvoiceStatusRow {
  if (
    (row.status === "sent" || row.status === "viewed") &&
    row.due_date &&
    istDaysSince(row.due_date) > 0 // past its due day in IST, not past 05:30 IST on it
  ) {
    return "overdue";
  }
  return row.status;
}

function mapInvoiceRow(row: InvoiceRow): InvoiceRecord {
  return {
    id: row.id,
    userId: row.user_id,
    invoiceNumber: row.invoice_number,
    clientId: row.client_id,
    projectId: row.project_id,
    issueDate: row.issue_date,
    dueDate: row.due_date,
    status: computeEffectiveStatus(row),
    taxMode: row.tax_mode,
    classification: row.classification,
    currency: row.currency,
    subtotal: row.subtotal,
    discount: row.discount_amount ?? 0,
    cgstAmount: row.cgst_amount,
    sgstAmount: row.sgst_amount,
    igstAmount: row.igst_amount,
    taxTotal: row.gst_amount,
    totalAmount: row.total_amount,
    fxRateToInr: (row as { fx_rate_to_inr?: number | null }).fx_rate_to_inr ?? 1,
    inrEquivalent: (row as { inr_equivalent?: number | null }).inr_equivalent ?? null,
    isExport: (row as { is_export?: boolean | null }).is_export ?? false,
    sellerStateCode: row.seller_state_code,
    clientStateCode: row.client_state_code,
    footerNote: row.footer_note,
    hsnSac: row.hsn_sac ?? null,
    notes: row.notes,
    terms: row.terms,
    paymentLink: row.payment_link,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    paymentReference: row.payment_reference,
    paymentAmount: row.payment_amount,
    paymentRecordedAt: row.payment_recorded_at,
    tdsApplicable: row.tds_applicable ?? false,
    tdsKind: row.tds_kind ?? null,
    tdsRatePct: row.tds_rate_pct == null ? null : Number(row.tds_rate_pct),
    tdsSection: row.tds_section ?? null,
    tdsExpectedAmount: Number(row.tds_expected_amount ?? 0),
    tdsDeductedAmount: Number(row.tds_deducted_amount ?? 0),
    tdsCertificateStatus: row.tds_certificate_status ?? "not_applicable",
    tdsCertificateRef: row.tds_certificate_ref ?? null,
    tdsCertificateReceivedAt: row.tds_certificate_received_at ?? null,
    msmeApplicable: row.msme_applicable ?? false,
    msmeUdyamNumber: row.msme_udyam_number ?? null,
    msmeDueDate: row.msme_due_date ?? null,
    creditedAmount: Number(row.credited_amount ?? 0),
    remindersPaused: row.reminders_paused ?? false,
    reminderLastOffset: row.reminder_last_offset ?? null,
    reminderLastSentAt: row.reminder_last_sent_at ?? null,
    reminderCount: row.reminder_count ?? 0,
    publicToken: row.public_token,
    viewedAt: row.viewed_at,
    sentAt: row.sent_at,
    paidAt: row.paid_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapItemRow(row: InvoiceItemRow): InvoiceItemRecord {
  return {
    id: row.id,
    description: row.description,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    gstRate: row.gst_rate,
    amount: row.amount,
    position: row.position,
  };
}

function mapPaymentRow(row: InvoicePaymentRow): InvoicePaymentRecord {
  return {
    id: row.id,
    invoiceId: row.invoice_id,
    source: row.source,
    method: row.method,
    amount: Number(row.amount),
    tdsAmount: Number(row.tds_amount ?? 0),
    currency: row.currency,
    receivedAmount: Number(row.received_amount),
    receivedCurrency: row.received_currency,
    fxRateToInvoice: Number(row.fx_rate_to_invoice ?? 1),
    inrEquivalent: row.inr_equivalent === null ? null : Number(row.inr_equivalent),
    paidAt: row.paid_at,
    reference: row.reference,
    proofUrl: row.proof_url,
    notes: row.notes,
    receiptId: row.receipt_id,
    createdAt: row.created_at,
  };
}

export interface ListInvoicesOptions {
  status?: InvoiceStatusRow | "all";
  clientId?: string;
  projectId?: string;
  search?: string;
  limit?: number;
}

export async function listInvoices(
  opts: ListInvoicesOptions = {},
): Promise<InvoiceRecord[]> {
  const supabase = await getServerSupabase();
  let q = supabase
    .from("invoices")
    .select("*")
    .order("issue_date", { ascending: false })
    .limit(opts.limit ?? 200);
  if (opts.status && opts.status !== "all") q = q.eq("status", opts.status);
  if (opts.clientId) q = q.eq("client_id", opts.clientId);
  if (opts.projectId) q = q.eq("project_id", opts.projectId);
  if (opts.search?.trim()) {
    const term = opts.search.trim().replace(/[%,]/g, "");
    q = q.ilike("invoice_number", `%${term}%`);
  }
  const { data, error } = await q;
  if (error || !data) throw new Error("Could not load invoices.");
  return (data as unknown as InvoiceRow[]).map(mapInvoiceRow);
}

export async function getInvoice(id: string): Promise<{
  invoice: InvoiceRecord;
  items: InvoiceItemRecord[];
} | null> {
  const supabase = await getServerSupabase();
  const [{ data: inv }, { data: items }] = await Promise.all([
    supabase.from("invoices").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("invoice_items")
      .select("*")
      .eq("invoice_id", id)
      .order("position", { ascending: true }),
  ]);
  if (!inv) return null;
  return {
    invoice: mapInvoiceRow(inv as unknown as InvoiceRow),
    items: ((items as unknown as InvoiceItemRow[]) ?? []).map(mapItemRow),
  };
}

export async function listInvoicePayments(
  invoiceId: string,
): Promise<InvoicePaymentRecord[]> {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("invoice_payments")
    .select("*")
    .eq("invoice_id", invoiceId)
    .order("paid_at", { ascending: false });
  if (error || !data) return [];
  return (data as unknown as InvoicePaymentRow[]).map(mapPaymentRow);
}

/**
 * Compute the next invoice number for the ACTIVE ORGANIZATION.
 *
 * Invoice numbers are unique per organization (0100), so every member of an
 * org must draw from one sequence. The org's numbering settings are the
 * owner's Settings > Invoice values (prefix / next number / padding); in a
 * personal org that is the user themself, so behaviour there is unchanged.
 * Resolved by `public.org_invoice_numbering` (0102).
 *
 * `_userId` is kept for call-site compatibility and is unused: the org is
 * resolved from the request. Pass `orgId` for background jobs that run with
 * the service role (no request org).
 *
 * Returns the formatted string AND the integer the caller passes to
 * `advanceInvoiceCounter` after saving.
 */
export async function nextInvoiceNumber(
  _userId?: string,
  options: { orgId?: string | null; client?: unknown } = {},
): Promise<{
  formatted: string;
  next: number;
  prefix: string;
}> {
  const supabase = asOrgClient(options.client ?? (await getServerSupabase()));
  const { data } = await supabase.rpc("org_invoice_numbering", {
    p_org: options.orgId ?? null,
  });
  const row = data?.[0];
  const prefix = row?.prefix ?? "INV-";
  const next = row?.next_number ?? 1;
  const padding = row?.padding ?? 4;
  return { formatted: formatInvoiceNumber(prefix, next, padding), next, prefix };
}

/**
 * Move the org's counter past `used`. Monotonic in SQL
 * (`greatest(current, used + 1)`), so concurrent saves by teammates can't
 * move it backwards. Best effort: never throws.
 */
export async function advanceInvoiceCounter(
  used: number,
  options: { orgId?: string | null; client?: unknown } = {},
): Promise<void> {
  const supabase = asOrgClient(options.client ?? (await getServerSupabase()));
  await supabase.rpc("advance_org_invoice_counter", {
    p_used: used,
    p_org: options.orgId ?? null,
  });
}

/**
 * Aggregate dashboard stats for invoices.
 *
 * IMPORTANT — accounting separation. Invoices are a DUE mechanism, not a
 * realisation of revenue. The returned shape deliberately splits:
 *
 *   - `totalInvoiced`     : sum of all invoices ever issued (sent/viewed/
 *                           paid/overdue/partially_paid). The headline
 *                           "we billed this much" number.
 *   - `collectedAllTime`  : sum of paid invoices. The only number that
 *                           represents actual money in the bank.
 *   - `paidThisMonth`     : collected revenue this calendar month.
 *   - `outstanding`       : sum of unpaid issued invoices (sent / viewed
 *                           / overdue / partially_paid). Equivalent to
 *                           accrued income in single-entry accounting
 *                           terms.
 *   - `overdueAmount`     : subset of `outstanding` that is past due.
 *
 * The previous single-number `paidThisMonth` shape is preserved for
 * back-compat with the existing dashboard widgets.
 */
export async function getInvoiceAggregates(): Promise<{
  paidThisMonth: number;
  collectedAllTime: number;
  totalInvoiced: number;
  outstanding: number;
  overdueAmount: number;
  overdueCount: number;
  draftCount: number;
  recent: InvoiceRecord[];
}> {
  const supabase = await getServerSupabase();
  const monthStart = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1),
  ).toISOString();

  // Pull just the small set of fields needed to compute every aggregate
  // in-app. For a single freelancer's lifetime invoice volume this is
  // tiny and far cheaper than running six separate `count`/`sum` queries.
  const [{ data: allRows }, { count: draftCount }, { data: recent }] =
    await Promise.all([
      supabase
        .from("invoices")
        .select("total_amount, inr_equivalent, fx_rate_to_inr, currency, paid_at, status, due_date"),
      supabase
        .from("invoices")
        .select("id", { count: "exact", head: true })
        .eq("status", "draft"),
      supabase
        .from("invoices")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(6),
    ]);

  type AggRow = {
    total_amount?: number;
    inr_equivalent?: number | null;
    fx_rate_to_inr?: number | string | null;
    currency?: string | null;
    paid_at?: string | null;
    status?: string;
    due_date?: string | null;
  };

  // Consolidate every invoice to INR. Prefer the locked inr_equivalent; if it's
  // missing (e.g. a legacy invoice from before FX was wired) fall back to the
  // locked fx_rate_to_inr, then to the raw amount only for INR invoices. A
  // foreign-currency invoice with no rate is NOT counted at face value (that's
  // the "$140 read as ₹140" bug).
  const toInrAmount = (r: AggRow): number => {
    if (r.inr_equivalent != null) return Number(r.inr_equivalent) || 0;
    const total = Number(r.total_amount) || 0;
    const rate = Number(r.fx_rate_to_inr) || 0;
    const isInr = !r.currency || r.currency.toUpperCase() === "INR";
    if (isInr) return total;
    if (rate > 0) return Math.round(total * rate * 100) / 100;
    return 0; // foreign amount with no rate — exclude rather than mis-count
  };
  const rows = (allRows as AggRow[] | null) ?? [];

  let paidThisMonth = 0;
  let collectedAllTime = 0;
  let totalInvoiced = 0;
  let outstanding = 0;
  let overdueAmount = 0;
  let overdueCount = 0;

  for (const r of rows) {
    const amt = toInrAmount(r);
    const storedStatus = r.status ?? "draft";
    const status =
      (storedStatus === "sent" || storedStatus === "viewed") &&
      r.due_date &&
      istDaysSince(r.due_date) > 0
        ? "overdue"
        : storedStatus;
    // Drafts have NOT been issued — they're not part of total_invoiced.
    if (status === "draft") continue;
    totalInvoiced += amt;

    if (status === "paid") {
      collectedAllTime += amt;
      if (r.paid_at && r.paid_at >= monthStart) {
        paidThisMonth += amt;
      }
      continue;
    }

    // Everything else issued-but-not-paid is outstanding.
    outstanding += amt;
    if (status === "overdue") {
      overdueAmount += amt;
      overdueCount += 1;
    }
  }

  return {
    paidThisMonth,
    collectedAllTime,
    totalInvoiced,
    outstanding,
    overdueAmount,
    overdueCount,
    draftCount: draftCount ?? 0,
    recent: ((recent as unknown as InvoiceRow[]) ?? []).map(mapInvoiceRow),
  };
}
