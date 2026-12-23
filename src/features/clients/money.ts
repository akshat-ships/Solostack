import type { InvoiceRecord } from "@/features/invoices/server";
import { cashToCome, isLate, isOpen } from "@/features/invoices/balance";
import { invoiceSettlement } from "@/features/invoices/balance";

export interface ClientMoney {
  billed: number;
  received: number;
  toCome: number;
  late: number;
}

/** What each client has been billed and has paid, in rupees. */
export function moneyByClient(invoices: InvoiceRecord[], today: string): Record<string, ClientMoney> {
  const groups = new Map<string, InvoiceRecord[]>();
  for (const invoice of invoices) {
    if (!invoice.clientId || ["draft", "cancelled"].includes(invoice.status)) continue;
    groups.set(invoice.clientId, [...(groups.get(invoice.clientId) ?? []), invoice]);
  }
  return Object.fromEntries(
    [...groups].map(([id, list]) => [
      id,
      list.reduce(
        (sum, invoice) => {
          const s = invoiceSettlement(invoice);
          const rate = Number(invoice.fxRateToInr) || 1;
          sum.billed += s.total * rate;
          sum.received += (s.total - s.balance) * rate;
          if (isOpen(invoice)) sum.toCome += cashToCome([invoice]);
          if (isLate(invoice, today)) sum.late += 1;
          return sum;
        },
        { billed: 0, received: 0, toCome: 0, late: 0 },
      ),
    ]),
  );
}
