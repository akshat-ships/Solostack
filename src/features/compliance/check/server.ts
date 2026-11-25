import "server-only";

/**
 * Compliance check loaders (Track 1.6).
 *
 * Invoices come through the request client (RLS = caller's active org). The
 * seller profile is the invoice OWNER's, read with the admin client because a
 * team member may not be able to read it.
 */

import { getServerSupabase } from "@/lib/supabase/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { asOrgClient } from "@/lib/supabase/org-client";
import type { ClientRow, InvoiceRow, UserProfileRow } from "@/lib/supabase/types";
import { financialYearBounds, financialYearOf, creditNoteDeadline } from "@/features/compliance/rules";
import { istDateOf } from "@/features/compliance/msme/claim";
import { checkInvoiceCompliance, type ComplianceIssue } from "./invoice-check";
import { getCurrentOrganizationId } from "@/features/organizations/server-context";

type SellerFields = Pick<
  UserProfileRow,
  "id" | "gst_registered" | "gstin" | "state_code" | "lut_number" | "udyam_number" | "udyam_category" | "gst_filing_frequency"
>;
type ClientFields = Pick<
  ClientRow,
  "id" | "gst_registered" | "gst_number" | "state_code" | "is_foreign" | "billing_address" | "address"
>;
type InvoiceFields = Pick<
  InvoiceRow,
  | "id" | "user_id" | "client_id" | "invoice_number" | "issue_date" | "due_date" | "status" | "tax_mode" | "classification"
  | "hsn_sac" | "seller_state_code" | "client_state_code" | "is_export" | "gst_amount" | "cgst_amount" | "sgst_amount"
  | "igst_amount" | "total_amount" | "credited_amount" | "inr_equivalent" | "tds_deducted_amount" | "tds_certificate_status"
  | "msme_applicable" | "msme_due_date" | "payment_amount"
>;

const INVOICE_COLS =
  "id, user_id, client_id, invoice_number, issue_date, due_date, status, tax_mode, classification, hsn_sac, seller_state_code, client_state_code, is_export, gst_amount, cgst_amount, sgst_amount, igst_amount, total_amount, credited_amount, inr_equivalent, tds_deducted_amount, tds_certificate_status, msme_applicable, msme_due_date, payment_amount";
const SELLER_COLS = "id, gst_registered, gstin, state_code, lut_number, udyam_number, udyam_category, gst_filing_frequency";
const CLIENT_COLS = "id, gst_registered, gst_number, state_code, is_foreign, billing_address, address";

function runCheck(inv: InvoiceFields, seller: SellerFields | null, client: ClientFields | null, today: string): ComplianceIssue[] {
  const taxTotal = (Number(inv.cgst_amount) || 0) + (Number(inv.sgst_amount) || 0) + (Number(inv.igst_amount) || 0) || Number(inv.gst_amount) || 0;
  return checkInvoiceCompliance({
    invoice: {
      number: inv.invoice_number,
      issueDate: inv.issue_date,
      dueDate: inv.due_date,
      taxMode: inv.tax_mode,
      classification: inv.classification,
      hsnSac: inv.hsn_sac,
      sellerStateCode: inv.seller_state_code ?? seller?.state_code ?? null,
      clientStateCode: inv.client_state_code ?? client?.state_code ?? null,
      isExport: Boolean(inv.is_export),
      taxTotal,
      total: Number(inv.total_amount) || 0,
      duplicateNumber: false, // invoice numbers are unique per org at the DB level
    },
    seller: {
      gstRegistered: seller?.gst_registered ?? false,
      gstin: seller?.gstin ?? null,
      stateCode: seller?.state_code ?? null,
      lutNumber: seller?.lut_number ?? null,
      udyamNumber: seller?.udyam_number ?? null,
      udyamCategory: seller?.udyam_category ?? null,
    },
    client: {
      exists: Boolean(client),
      gstRegistered: client?.gst_registered ?? false,
      gstin: client?.gst_number ?? null,
      stateCode: client?.state_code ?? null,
      isForeign: client?.is_foreign ?? false,
      hasAddress: Boolean((client?.billing_address ?? client?.address ?? "").trim()),
    },
    today,
  });
}

/** Issues for one invoice, or null if the caller can't see it. */
export async function checkInvoiceById(invoiceId: string): Promise<ComplianceIssue[] | null> {
  const supabase = asOrgClient(await getServerSupabase());
  const { data } = await supabase.from("invoices").select(INVOICE_COLS).eq("id", invoiceId).maybeSingle();
  const inv = data as InvoiceFields | null;
  if (!inv) return null;
  const admin = getAdminSupabase();
  const [{ data: seller }, clientRes] = await Promise.all([
    admin.from("user_profiles").select(SELLER_COLS).eq("id", inv.user_id).maybeSingle(),
    inv.client_id
      ? admin.from("clients").select(CLIENT_COLS).eq("id", inv.client_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  return runCheck(inv, seller as SellerFields | null, clientRes.data as ClientFields | null, istDateOf());
}

export interface HealthCheck {
  financialYear: string;
  today: string;
  seller: SellerFields | null;
  invoicesChecked: number;
  invoicesWithErrors: Array<{ id: string; number: string; issueDate: string; issues: ComplianceIssue[] }>;
  invoicesWithWarnings: number;
  /** FY aggregate turnover (INR, net of credit notes), for registration/e-invoice thresholds. */
  turnover: number;
  tdsCertificatesPending: number;
  tdsAwaitingAmount: number;
  msmeOverdue: number;
  /** Credit-note cut-off for last FY's invoices, if still ahead. */
  creditNoteCutoff: { forFy: string; date: string } | null;
}

export async function runHealthCheck(): Promise<HealthCheck> {
  const today = istDateOf();
  const fy = financialYearOf(today);
  const { start, end } = financialYearBounds(today);
  const supabase = asOrgClient(await getServerSupabase());
  const { data } = await supabase
    .from("invoices")
    .select(INVOICE_COLS)
    .gte("issue_date", start)
    .lte("issue_date", end)
    .not("status", "in", "(draft,cancelled)")
    .order("issue_date", { ascending: false })
    .limit(3000);
  const invoices = (data as InvoiceFields[] | null) ?? [];

  const admin = getAdminSupabase();
  const sellerIds = [...new Set(invoices.map((i) => i.user_id))];
  const clientIds = [...new Set(invoices.map((i) => i.client_id).filter((v): v is string => Boolean(v)))];
  // The business being checked is the active org's OWNER — an accountant or
  // team member viewing the page has their own (irrelevant) profile.
  const orgId = await getCurrentOrganizationId();
  const { data: orgRow } = orgId
    ? await admin.from("organizations").select("owner_user_id").eq("id", orgId).maybeSingle()
    : { data: null };
  const ownerId = (orgRow as { owner_user_id?: string } | null)?.owner_user_id ?? null;
  const [sellersRes, clientsRes, meRes] = await Promise.all([
    sellerIds.length ? admin.from("user_profiles").select(SELLER_COLS).in("id", sellerIds) : Promise.resolve({ data: [] }),
    clientIds.length ? admin.from("clients").select(CLIENT_COLS).in("id", clientIds) : Promise.resolve({ data: [] }),
    ownerId ? admin.from("user_profiles").select(SELLER_COLS).eq("id", ownerId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const sellers = new Map(((sellersRes.data as SellerFields[] | null) ?? []).map((s) => [s.id, s]));
  const clients = new Map(((clientsRes.data as ClientFields[] | null) ?? []).map((c) => [c.id, c]));

  const withErrors: HealthCheck["invoicesWithErrors"] = [];
  let withWarnings = 0;
  let turnover = 0;
  let tdsPending = 0;
  let tdsAwaiting = 0;
  let msmeOverdue = 0;

  for (const inv of invoices) {
    const issues = runCheck(inv, sellers.get(inv.user_id) ?? null, inv.client_id ? (clients.get(inv.client_id) ?? null) : null, today);
    if (issues.some((i) => i.severity === "error")) {
      withErrors.push({ id: inv.id, number: inv.invoice_number, issueDate: inv.issue_date, issues });
    } else if (issues.length) withWarnings += 1;

    const total = Number(inv.total_amount) || 0;
    const inr = Number(inv.inr_equivalent ?? total) || total;
    const creditShare = total > 0 ? Math.min(1, (Number(inv.credited_amount) || 0) / total) : 0;
    turnover += inr * (1 - creditShare);

    if (Number(inv.tds_deducted_amount) > 0 && inv.tds_certificate_status !== "received") {
      tdsPending += 1;
      tdsAwaiting += Number(inv.tds_deducted_amount);
    }
    if (inv.msme_applicable && inv.msme_due_date && inv.msme_due_date < today && inv.status !== "paid") msmeOverdue += 1;
  }

  // Last FY's credit-note cut-off, while it's still ahead.
  const lastFyDay = `${Number(fy.slice(0, 4))}-03-31`;
  const cutoff = creditNoteDeadline(lastFyDay).reportBy;

  return {
    financialYear: fy,
    today,
    seller: (meRes.data as SellerFields | null) ?? null,
    invoicesChecked: invoices.length,
    invoicesWithErrors: withErrors,
    invoicesWithWarnings: withWarnings,
    turnover: Math.round(turnover),
    tdsCertificatesPending: tdsPending,
    tdsAwaitingAmount: Math.round(tdsAwaiting * 100) / 100,
    msmeOverdue,
    creditNoteCutoff: cutoff >= today ? { forFy: financialYearOf(lastFyDay), date: cutoff } : null,
  };
}
