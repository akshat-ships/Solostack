/**
 * Credit note amounts (Track 1.4). Pure — tested in credit-notes.test.ts.
 *
 * A credit note reduces an issued invoice. The user enters how much value to
 * credit BEFORE GST (or "the rest of the invoice"); GST comes back at the
 * invoice's own rates and split (CGST+SGST or IGST), so the note mirrors the
 * original document.
 *
 * GST can only be reduced if the note is declared by 30 November after the
 * end of the invoice's financial year (CGST Act s. 34(2) — the cut-off is in
 * rules/gst-documents.ts, marked disputed). After that, or when the invoice
 * had no GST, it is a "financial" credit note: it reduces what the client
 * owes but carries no GST.
 */

import { creditNoteDeadline, financialYearOf } from "@/features/compliance/rules";

export type CreditNoteReason =
  | "deficiency"
  | "post_sale_discount"
  | "rate_correction"
  | "cancellation"
  | "return"
  | "other";

export const CREDIT_NOTE_REASONS: ReadonlyArray<{ value: CreditNoteReason; label: string }> = [
  { value: "post_sale_discount", label: "Discount after the invoice" },
  { value: "deficiency", label: "Deficiency in services" },
  { value: "rate_correction", label: "Price or rate charged too high" },
  { value: "cancellation", label: "Services cancelled / not delivered" },
  { value: "return", label: "Goods or deliverables returned" },
  { value: "other", label: "Other" },
];

export interface CreditableInvoice {
  issueDate: string;
  /** Value before GST: subtotal − discount. */
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  /** Issued credit notes so far (total incl. GST). */
  credited: number;
}

export interface CreditNoteAmounts {
  gstAdjusted: boolean;
  /** Why GST isn't adjusted, when it isn't. */
  financialReason: "no_gst_on_invoice" | "deadline_passed" | null;
  deadline: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  total: number;
  /** What is still creditable after this note. */
  remainingAfter: number;
  financialYear: string;
}

export type CreditNoteInput =
  | { mode: "full" }
  | { mode: "partial"; taxableAmount: number };

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function computeCreditNote(
  invoice: CreditableInvoice,
  input: CreditNoteInput,
  issueDate: string,
): CreditNoteAmounts | { error: string } {
  const remaining = r2(Math.max(0, invoice.total - invoice.credited));
  if (remaining <= 0) return { error: "This invoice is already fully credited." };

  const invoiceTax = r2(invoice.cgst + invoice.sgst + invoice.igst);
  const deadline = creditNoteDeadline(invoice.issueDate).reportBy;
  const hasGst = invoiceTax > 0 && invoice.taxableValue > 0;
  const inTime = issueDate <= deadline;
  const gstAdjusted = hasGst && inTime;
  const financialReason = !hasGst ? "no_gst_on_invoice" : !inTime ? "deadline_passed" : null;

  // Ratio of total to pre-GST value on this invoice (1.18 at 18%).
  const grossUp = invoice.taxableValue > 0 ? invoice.total / invoice.taxableValue : 1;

  let total: number;
  if (input.mode === "full") {
    total = remaining;
  } else {
    if (!(input.taxableAmount > 0)) return { error: "Enter an amount to credit." };
    total = gstAdjusted ? r2(input.taxableAmount * grossUp) : r2(input.taxableAmount);
    if (total > remaining + 0.01) {
      return { error: `You can credit at most ${remaining.toFixed(2)} more on this invoice.` };
    }
    total = Math.min(total, remaining);
  }

  let cgst = 0, sgst = 0, igst = 0, taxable = total;
  if (gstAdjusted) {
    const share = total / invoice.total;
    cgst = r2(invoice.cgst * share);
    sgst = r2(invoice.sgst * share);
    igst = r2(invoice.igst * share);
    taxable = r2(total - cgst - sgst - igst);
  }
  const tax = r2(cgst + sgst + igst);

  return {
    gstAdjusted,
    financialReason,
    deadline,
    taxable,
    cgst,
    sgst,
    igst,
    tax,
    total: r2(taxable + tax),
    remainingAfter: r2(remaining - (taxable + tax)),
    financialYear: financialYearOf(issueDate),
  };
}
