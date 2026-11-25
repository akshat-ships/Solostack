import "server-only";

/**
 * Loads a return period for GSTR-1 (Track 1.5). Request client → RLS keeps
 * it to the caller's active organisation. Clients come via the admin client
 * by id once their invoices have passed RLS.
 */

import { getServerSupabase } from "@/lib/supabase/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { asOrgClient } from "@/lib/supabase/org-client";
import { isValidGstin } from "@/features/gst/validation";
import type { ClientRow, CreditNoteRow, InvoiceItemRow, InvoiceRow } from "@/lib/supabase/types";
import { buildGstr1, parseReturnPeriod, type Gstr1CreditNote, type Gstr1Invoice, type Gstr1Result } from "./build";

const INV_COLS =
  "id, invoice_number, issue_date, status, is_export, tax_mode, client_id, client_state_code, seller_state_code, total_amount, subtotal, discount_amount, cgst_amount, sgst_amount, igst_amount, hsn_sac";

type InvRow = Pick<
  InvoiceRow,
  "id" | "invoice_number" | "issue_date" | "status" | "is_export" | "tax_mode" | "client_id" | "client_state_code" | "seller_state_code" | "total_amount" | "subtotal" | "discount_amount" | "cgst_amount" | "sgst_amount" | "igst_amount" | "hsn_sac"
>;

export async function loadGstr1(period: string): Promise<(Gstr1Result & { label: string; start: string; end: string }) | null> {
  const bounds = parseReturnPeriod(period);
  if (!bounds) return null;
  const supabase = asOrgClient(await getServerSupabase());

  const [{ data: invData }, { data: cnData }] = await Promise.all([
    supabase
      .from("invoices")
      .select(INV_COLS)
      .gte("issue_date", bounds.start)
      .lte("issue_date", bounds.end)
      .neq("status", "draft")
      .order("issue_date", { ascending: true })
      .limit(5000),
    supabase
      .from("credit_notes")
      .select("*")
      .gte("issue_date", bounds.start)
      .lte("issue_date", bounds.end)
      .order("issue_date", { ascending: true })
      .limit(5000),
  ]);
  const periodInvoices = (invData as InvRow[] | null) ?? [];
  const creditNotes = (cnData as CreditNoteRow[] | null) ?? [];

  // Original invoices of credit notes issued this period may be older.
  const have = new Set(periodInvoices.map((i) => i.id));
  const missing = [...new Set(creditNotes.map((c) => c.invoice_id))].filter((id) => !have.has(id));
  const { data: olderData } = missing.length
    ? await supabase.from("invoices").select(INV_COLS).in("id", missing)
    : { data: [] };
  const allInvoices = [...periodInvoices, ...((olderData as InvRow[] | null) ?? [])];

  const ids = allInvoices.map((i) => i.id);
  const clientIds = [...new Set(allInvoices.map((i) => i.client_id).filter((v): v is string => Boolean(v)))];
  const admin = getAdminSupabase();
  const [{ data: itemData }, { data: clientData }] = await Promise.all([
    ids.length ? supabase.from("invoice_items").select("invoice_id, amount, gst_rate").in("invoice_id", ids) : Promise.resolve({ data: [] }),
    clientIds.length
      ? admin.from("clients").select("id, full_name, business_name, gst_registered, gst_number").in("id", clientIds)
      : Promise.resolve({ data: [] }),
  ]);
  const items = new Map<string, Array<{ amount: number; gstRate: number }>>();
  for (const it of (itemData as Array<Pick<InvoiceItemRow, "invoice_id" | "amount" | "gst_rate">> | null) ?? []) {
    const list = items.get(it.invoice_id) ?? [];
    list.push({ amount: Number(it.amount) || 0, gstRate: Number(it.gst_rate) || 0 });
    items.set(it.invoice_id, list);
  }
  const clients = new Map(
    ((clientData as Array<Pick<ClientRow, "id" | "full_name" | "business_name" | "gst_registered" | "gst_number">> | null) ?? []).map((c) => [c.id, c]),
  );

  const toGstr1 = (i: InvRow): Gstr1Invoice => {
    const c = i.client_id ? clients.get(i.client_id) : undefined;
    const gstin = c?.gst_number && isValidGstin(c.gst_number) ? c.gst_number.trim().toUpperCase() : null;
    return {
      id: i.id,
      number: i.invoice_number,
      issueDate: i.issue_date,
      cancelled: i.status === "cancelled",
      isExport: Boolean(i.is_export),
      taxMode: i.tax_mode,
      recipient: { registered: Boolean(c?.gst_registered && gstin), gstin, name: c?.business_name || c?.full_name || "" },
      placeOfSupply: i.client_state_code,
      sellerStateCode: i.seller_state_code,
      total: Number(i.total_amount) || 0,
      subtotal: Number(i.subtotal) || 0,
      discount: Number(i.discount_amount) || 0,
      cgst: Number(i.cgst_amount) || 0,
      sgst: Number(i.sgst_amount) || 0,
      igst: Number(i.igst_amount) || 0,
      sac: i.hsn_sac?.trim() || null,
      items: items.get(i.id) ?? [],
    };
  };

  const original = new Map(allInvoices.map((i) => [i.id, toGstr1(i)]));
  const notes: Gstr1CreditNote[] = creditNotes.map((c) => ({
    number: c.credit_note_number,
    issueDate: c.issue_date,
    cancelled: c.status === "cancelled",
    gstAdjusted: c.gst_adjusted,
    invoiceId: c.invoice_id,
    taxable: Number(c.taxable_amount),
    cgst: Number(c.cgst_amount),
    sgst: Number(c.sgst_amount),
    igst: Number(c.igst_amount),
    total: Number(c.total_amount),
  }));

  const result = buildGstr1({
    periodLabel: bounds.label,
    invoices: periodInvoices.map((i) => original.get(i.id)!),
    originalInvoices: original,
    creditNotes: notes,
  });
  return { ...result, ...bounds };
}
