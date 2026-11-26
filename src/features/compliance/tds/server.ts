import "server-only";

/**
 * TDS ledger loader (Track 1.2). Reads through the request-scoped client so
 * RLS keeps it to the caller's organisation.
 */

import { istDate } from "@/lib/ist-days";
import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import { parseFinancialYear, summarizeTdsLedger, type TdsLedgerInvoice, type TdsLedgerSummary } from "./ledger";

/** PAN is characters 3–12 of a GSTIN. */
function panFromGstin(gstin: string | null | undefined): string | null {
  const g = (gstin ?? "").trim().toUpperCase();
  return /^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(g) ? g.slice(2, 12) : null;
}

export async function loadTdsLedger(fyParam: string | null | undefined): Promise<{
  fy: string;
  start: string;
  end: string;
  rows: TdsLedgerInvoice[];
  summary: TdsLedgerSummary;
}> {
  const today = istDate();
  const { fy, start, end } = parseFinancialYear(fyParam, today);
  const supabase = asOrgClient(await getServerSupabase());

  const { data } = await supabase
    .from("invoices")
    .select(
      "id, invoice_number, issue_date, client_id, status, total_amount, subtotal, discount_amount, tds_applicable, tds_section, tds_rate_pct, tds_expected_amount, tds_deducted_amount, tds_certificate_status, tds_certificate_ref",
    )
    .gte("issue_date", start)
    .lte("issue_date", end)
    .not("status", "in", "(draft,cancelled)")
    .or("tds_applicable.eq.true,tds_deducted_amount.gt.0")
    .order("issue_date", { ascending: true })
    .limit(5000);

  type Row = {
    id: string;
    invoice_number: string;
    issue_date: string;
    client_id: string | null;
    status: string;
    total_amount: number | string;
    subtotal: number | string | null;
    discount_amount: number | string | null;
    tds_section: string | null;
    tds_rate_pct: number | string | null;
    tds_expected_amount: number | string | null;
    tds_deducted_amount: number | string | null;
    tds_certificate_status: "not_applicable" | "pending" | "received";
    tds_certificate_ref: string | null;
  };
  const invoices = (data as Row[] | null) ?? [];

  const clientIds = [...new Set(invoices.map((i) => i.client_id).filter((v): v is string => Boolean(v)))];
  const clients = new Map<string, { name: string; pan: string | null }>();
  if (clientIds.length > 0) {
    const { data: clientRows } = await supabase
      .from("clients")
      .select("id, full_name, business_name, company_name, gst_number")
      .in("id", clientIds);
    for (const c of (clientRows as Array<{
      id: string;
      full_name: string;
      business_name: string | null;
      company_name: string | null;
      gst_number: string | null;
    }> | null) ?? []) {
      clients.set(c.id, { name: c.business_name || c.company_name || c.full_name, pan: panFromGstin(c.gst_number) });
    }
  }

  const rows: TdsLedgerInvoice[] = invoices.map((i) => {
    const c = i.client_id ? clients.get(i.client_id) : undefined;
    return {
      id: i.id,
      invoiceNumber: i.invoice_number,
      issueDate: i.issue_date,
      clientId: i.client_id,
      clientName: c?.name ?? "No client",
      clientPan: c?.pan ?? null,
      total: Number(i.total_amount) || 0,
      taxableValue: Math.max(0, (Number(i.subtotal) || 0) - (Number(i.discount_amount) || 0)),
      section: i.tds_section,
      ratePct: i.tds_rate_pct == null ? null : Number(i.tds_rate_pct),
      expected: Number(i.tds_expected_amount) || 0,
      deducted: Number(i.tds_deducted_amount) || 0,
      certificateStatus: i.tds_certificate_status,
      certificateRef: i.tds_certificate_ref,
      status: i.status,
    };
  });

  return { fy, start, end, rows, summary: summarizeTdsLedger(fy, rows) };
}
