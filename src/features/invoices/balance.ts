import type { InvoiceRecord } from "./server";
import { settlementFromSummary } from "./settlement";

export type InvoiceFilter = "all" | "late" | "paid" | "draft";

export const invoiceSettlement = (invoice: InvoiceRecord) =>
  settlementFromSummary({
    total_amount: invoice.totalAmount,
    payment_amount: invoice.paymentAmount,
    tds_applicable: invoice.tdsApplicable,
    tds_expected_amount: invoice.tdsExpectedAmount,
    tds_deducted_amount: invoice.tdsDeductedAmount,
    credited_amount: invoice.creditedAmount,
    status: invoice.status,
  });

/** Sent, and money is still to come. */
export const isOpen = (invoice: InvoiceRecord) =>
  !["draft", "cancelled", "paid"].includes(invoice.status) && !invoiceSettlement(invoice).settled;

export const isLate = (invoice: InvoiceRecord, today: string) =>
  isOpen(invoice) && invoice.dueDate < today;

export function matchesFilter(invoice: InvoiceRecord, filter: InvoiceFilter, today: string) {
  if (filter === "late") return isLate(invoice, today);
  if (filter === "all") return true;
  return invoice.status === filter;
}

/** Cash still to arrive, in rupees. Foreign invoices use the rate saved on them. */
export const cashToCome = (invoices: InvoiceRecord[]) =>
  invoices
    .filter(isOpen)
    .reduce((sum, i) => sum + invoiceSettlement(i).payableNow * (Number(i.fxRateToInr) || 1), 0);
