import "server-only";

/** Credit note reads (Track 1.4). Request client → RLS keeps it to the active org. */

import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import type { CreditNoteRow } from "@/lib/supabase/types";

export interface CreditNoteRecord {
  id: string;
  invoiceId: string;
  number: string;
  financialYear: string;
  issueDate: string;
  reason: CreditNoteRow["reason"];
  reasonNote: string | null;
  gstAdjusted: boolean;
  currency: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  total: number;
  status: CreditNoteRow["status"];
  cancelledAt: string | null;
}

export function mapCreditNote(r: CreditNoteRow): CreditNoteRecord {
  return {
    id: r.id,
    invoiceId: r.invoice_id,
    number: r.credit_note_number,
    financialYear: r.financial_year,
    issueDate: r.issue_date,
    reason: r.reason,
    reasonNote: r.reason_note,
    gstAdjusted: r.gst_adjusted,
    currency: r.currency,
    taxable: Number(r.taxable_amount),
    cgst: Number(r.cgst_amount),
    sgst: Number(r.sgst_amount),
    igst: Number(r.igst_amount),
    tax: Number(r.tax_total),
    total: Number(r.total_amount),
    status: r.status,
    cancelledAt: r.cancelled_at,
  };
}

export async function listCreditNotesForInvoice(invoiceId: string): Promise<CreditNoteRecord[]> {
  const supabase = asOrgClient(await getServerSupabase());
  const { data } = await supabase
    .from("credit_notes")
    .select("*")
    .eq("invoice_id", invoiceId)
    .order("created_at", { ascending: true });
  return ((data as CreditNoteRow[] | null) ?? []).map(mapCreditNote);
}

export async function getCreditNote(id: string): Promise<CreditNoteRecord | null> {
  const supabase = asOrgClient(await getServerSupabase());
  const { data } = await supabase.from("credit_notes").select("*").eq("id", id).maybeSingle();
  return data ? mapCreditNote(data as CreditNoteRow) : null;
}
