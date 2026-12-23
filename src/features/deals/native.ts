import { settlementFromSummary } from "../invoices/settlement";
import { payerKey } from "./model";

type InvoiceSummary = Parameters<typeof settlementFromSummary>[0] & {
  id: string;
  invoice_number: string;
  currency: string;
  due_date: string | null;
};

// Existing invoice amounts are in rupees. Convert once at this boundary.
// Keep the native ledger separate even when a reference appears to match.
export function nativeOverview(rows: InvoiceSummary[], externalNames: string[]) {
  const names = new Set(externalNames.map(payerKey));
  return rows.flatMap((row) => {
    if (
      row.currency !== "INR" ||
      !["sent", "viewed", "overdue", "partially_paid"].includes(row.status ?? "")
    )
      return [];
    const minor = Math.round(settlementFromSummary(row).payableNow * 100);
    if (!Number.isSafeInteger(minor) || minor <= 0) return [];
    return [
      {
        id: row.id,
        reference: row.invoice_number,
        due: row.due_date,
        minor,
        possibleOverlap: names.has(payerKey(row.invoice_number)),
      },
    ];
  });
}
