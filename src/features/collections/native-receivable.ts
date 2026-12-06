import { settlementFromSummary } from "@/features/invoices/settlement";
import type { CaseObservation, InvoiceObservation } from "./case-policy";

/** M1 is native-only. No persisted receivable identity exists yet. */
export interface NativeReceivableObservation {
  sourceKind: "native_invoice";
  sourceReference: string;
  organizationId: string;
  payerId: string | null;
  currency: string;
  provenance: "native_invoice_summary";
  observation: CaseObservation;
}

type NativeInvoice = Parameters<typeof settlementFromSummary>[0] & {
  id: string;
  client_id: string | null;
  currency: string | null;
  due_date: string | null;
  reminders_paused: boolean | null;
};

/** Pure adapter over already workspace-scoped reads. Not an authorization boundary. */
export function observeNativeReceivable(input: {
  organizationId: string;
  caseInvoiceId: string;
  invoice: NativeInvoice;
  pendingClaim: boolean;
  client: { reminders_paused: boolean | null } | null;
  seller: { invoice_send_reminders: boolean | null } | null;
}): NativeReceivableObservation {
  const { invoice, client, seller } = input;
  if (invoice.id !== input.caseInvoiceId || !input.organizationId) throw new Error("Invalid native receivable identity");
  if (!invoice.due_date || invoice.status === "draft") throw new Error("Invoice not eligible for collections");
  const settlement = settlementFromSummary({ ...invoice, status: undefined });
  return {
    sourceKind: "native_invoice", sourceReference: invoice.id,
    organizationId: input.organizationId, payerId: invoice.client_id,
    currency: invoice.currency || "INR", provenance: "native_invoice_summary",
    observation: {
      caseId: input.caseInvoiceId, dueDate: invoice.due_date,
      payableNow: settlement.payableNow, cashReceived: settlement.cashReceived,
      settled: settlement.settled, settlementUncertain: invoice.status === "paid" && !settlement.settled,
      cancelled: invoice.status === "cancelled", pendingClaim: input.pendingClaim,
      remindersPaused: Boolean(invoice.reminders_paused || !client || client.reminders_paused || !seller || seller.invoice_send_reminders === false),
    },
  };
}

/** Preserve native snapshot serialization and review fingerprints during M1. */
export function nativeInvoiceObservation(receivable: NativeReceivableObservation): InvoiceObservation {
  const { caseId, ...fields } = receivable.observation;
  if (caseId !== receivable.sourceReference) throw new Error("Invalid native receivable identity");
  return { invoiceId: caseId, ...fields };
}
