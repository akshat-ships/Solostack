import { daysBetween, type OpenInvoice } from "./ageing";

export const LATE_COLUMNS = [
  { title: "Up to a week late", from: 1, to: 7 },
  { title: "One to two weeks", from: 8, to: 14 },
  { title: "Over two weeks", from: 15, to: Infinity },
] as const;

/** Late invoices grouped by how long they have waited, oldest first. */
export function lateColumns(invoices: OpenInvoice[], today: string) {
  return LATE_COLUMNS.map((column) => ({
    title: column.title,
    items: invoices
      .map((invoice) => ({ invoice, days: daysBetween(invoice.dueDate, today) }))
      .filter((x) => x.invoice.outstanding > 0 && x.days >= column.from && x.days <= column.to)
      .sort((a, b) => b.days - a.days),
  }));
}
