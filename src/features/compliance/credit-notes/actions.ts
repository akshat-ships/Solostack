"use server";

/**
 * Issue / cancel GST credit notes (Track 1.4).
 *
 * Runs on the request client, so RLS decides which invoices the caller can
 * credit. The DB trigger refuses to credit more than the invoice total, and
 * issued notes can only be cancelled, never edited or deleted.
 */

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import { istDateOf } from "@/features/compliance/msme/claim";
import type { InvoiceRow } from "@/lib/supabase/types";
import { computeCreditNote } from "./compute";

export type CreditNoteActionResult =
  | { ok: true; number?: string; message?: string }
  | { ok: false; error: string };

const issueSchema = z.object({
  invoiceId: z.string().uuid("Invalid invoice."),
  mode: z.enum(["full", "partial"]),
  taxableAmount: z.coerce.number().positive().max(1e12).optional(),
  reason: z.enum(["deficiency", "post_sale_discount", "rate_correction", "cancellation", "return", "other"]),
  reasonNote: z.string().trim().max(300).optional(),
});

export async function issueCreditNoteAction(
  _prev: CreditNoteActionResult | undefined,
  formData: FormData,
): Promise<CreditNoteActionResult> {
  const parsed = issueSchema.safeParse({
    invoiceId: formData.get("invoiceId"),
    mode: formData.get("mode"),
    taxableAmount: formData.get("taxableAmount") || undefined,
    reason: formData.get("reason"),
    reasonNote: formData.get("reasonNote") || undefined,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  if (parsed.data.mode === "partial" && !parsed.data.taxableAmount) {
    return { ok: false, error: "Enter the amount to credit." };
  }
  if (parsed.data.reason === "other" && !parsed.data.reasonNote) {
    return { ok: false, error: "Say briefly why you're issuing this credit note." };
  }

  const raw = await getServerSupabase();
  const {
    data: { user },
  } = await raw.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const supabase = asOrgClient(raw);

  const { data: invoiceRow } = await supabase
    .from("invoices")
    .select("id, client_id, invoice_number, issue_date, status, currency, subtotal, discount_amount, cgst_amount, sgst_amount, igst_amount, total_amount, credited_amount")
    .eq("id", parsed.data.invoiceId)
    .maybeSingle();
  const invoice = invoiceRow as Pick<
    InvoiceRow,
    "id" | "client_id" | "invoice_number" | "issue_date" | "status" | "currency" | "subtotal" | "discount_amount" | "cgst_amount" | "sgst_amount" | "igst_amount" | "total_amount" | "credited_amount"
  > | null;
  if (!invoice) return { ok: false, error: "Invoice not found." };
  if (invoice.status === "draft") {
    return { ok: false, error: "This invoice is still a draft — edit it instead of issuing a credit note." };
  }
  if (invoice.status === "cancelled") return { ok: false, error: "This invoice is cancelled." };

  const today = istDateOf();
  const amounts = computeCreditNote(
    {
      issueDate: invoice.issue_date,
      taxableValue: Math.max(0, Number(invoice.subtotal) - Number(invoice.discount_amount)),
      cgst: Number(invoice.cgst_amount) || 0,
      sgst: Number(invoice.sgst_amount) || 0,
      igst: Number(invoice.igst_amount) || 0,
      total: Number(invoice.total_amount) || 0,
      credited: Number(invoice.credited_amount) || 0,
    },
    parsed.data.mode === "full" ? { mode: "full" } : { mode: "partial", taxableAmount: parsed.data.taxableAmount! },
    today,
  );
  if ("error" in amounts) return { ok: false, error: amounts.error };

  const { data: number, error: numberError } = await supabase.rpc("next_credit_note_number", {
    p_fy: amounts.financialYear,
  });
  if (numberError || !number) return { ok: false, error: "Couldn't number the credit note. Try again." };

  const { error } = await supabase.from("credit_notes").insert({
    user_id: user.id,
    invoice_id: invoice.id,
    client_id: invoice.client_id,
    credit_note_number: number as string,
    financial_year: amounts.financialYear,
    issue_date: today,
    reason: parsed.data.reason,
    reason_note: parsed.data.reasonNote ?? null,
    gst_adjusted: amounts.gstAdjusted,
    currency: invoice.currency,
    taxable_amount: amounts.taxable,
    cgst_amount: amounts.cgst,
    sgst_amount: amounts.sgst,
    igst_amount: amounts.igst,
    tax_total: amounts.tax,
    total_amount: amounts.total,
  } as never);
  if (error) {
    return {
      ok: false,
      error: error.message.includes("exceed")
        ? "That would credit more than the invoice total."
        : "Couldn't issue the credit note.",
    };
  }

  await raw.from("activity_events").insert({
    user_id: user.id,
    kind: "credit_note_issued",
    entity_type: "invoice",
    entity_id: invoice.id,
    title: `Credit note ${number} issued against ${invoice.invoice_number}`,
    metadata: { total: amounts.total, gstAdjusted: amounts.gstAdjusted, reason: parsed.data.reason },
  } as never);

  revalidatePath(`/dashboard/invoices/${invoice.id}`);
  revalidatePath("/dashboard/invoices");
  return { ok: true, number: number as string };
}

const cancelSchema = z.object({ creditNoteId: z.string().uuid() });

export async function cancelCreditNoteAction(
  _prev: CreditNoteActionResult | undefined,
  formData: FormData,
): Promise<CreditNoteActionResult> {
  const parsed = cancelSchema.safeParse({ creditNoteId: formData.get("creditNoteId") });
  if (!parsed.success) return { ok: false, error: "Invalid credit note." };
  const raw = await getServerSupabase();
  const {
    data: { user },
  } = await raw.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const supabase = asOrgClient(raw);

  const { data, error } = await supabase
    .from("credit_notes")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() } as never)
    .eq("id", parsed.data.creditNoteId)
    .eq("status", "issued")
    .select("invoice_id, credit_note_number");
  if (error || !data || data.length === 0) return { ok: false, error: "Couldn't cancel this credit note." };
  const row = data[0] as { invoice_id: string; credit_note_number: string };

  await raw.from("activity_events").insert({
    user_id: user.id,
    kind: "credit_note_cancelled",
    entity_type: "invoice",
    entity_id: row.invoice_id,
    title: `Credit note ${row.credit_note_number} cancelled`,
  } as never);

  revalidatePath(`/dashboard/invoices/${row.invoice_id}`);
  return { ok: true, message: "Credit note cancelled." };
}
