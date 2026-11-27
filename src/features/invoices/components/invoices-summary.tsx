import * as React from "react";
import { StatStrip } from "@/components/shared/stat-strip";
import { formatINR } from "@/lib/format";

import type { InvoiceRecord } from "../server";

interface SummaryStats {
  paidThisMonthAmount: number;
  paidThisMonthCount: number;
  paidAllTimeAmount: number;
  paidAllTimeCount: number;
  emailedCount: number;
  averageInvoiceAmount: number;
}

/**
 * Derive the four KPI tiles from a snapshot of invoices. Pure and
 * deterministic — safe to memoize at the call site.
 */
export function computeInvoiceStats(invoices: InvoiceRecord[]): SummaryStats {
  const now = new Date();
  const startOfMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );

  let paidThisMonthAmount = 0;
  let paidThisMonthCount = 0;
  let paidAllTimeAmount = 0;
  let paidAllTimeCount = 0;
  let emailedCount = 0;

  // Consolidate every invoice to INR so a foreign-currency invoice (e.g. a
  // $140 export invoice) is never counted as ₹140. Prefer the locked
  // inr_equivalent; otherwise convert via the stored FX rate; otherwise assume
  // the amount is already INR.
  const toInr = (inv: InvoiceRecord): number => {
    if (inv.inrEquivalent != null) return Number(inv.inrEquivalent) || 0;
    const rate = Number(inv.fxRateToInr) || 1;
    return (Number(inv.totalAmount) || 0) * rate;
  };

  for (const inv of invoices) {
    const total = toInr(inv);
    if (inv.status === "paid") {
      paidAllTimeAmount += total;
      paidAllTimeCount += 1;
      if (inv.paidAt && new Date(inv.paidAt) >= startOfMonth) {
        paidThisMonthAmount += total;
        paidThisMonthCount += 1;
      }
    }
    if (inv.sentAt) emailedCount += 1;
  }

  return {
    paidThisMonthAmount,
    paidThisMonthCount,
    paidAllTimeAmount,
    paidAllTimeCount,
    emailedCount,
    averageInvoiceAmount:
      paidAllTimeCount > 0 ? paidAllTimeAmount / paidAllTimeCount : 0,
  };
}

export function InvoicesSummary({
  invoices,
}: {
  invoices: InvoiceRecord[];
}) {
  const stats = React.useMemo(() => computeInvoiceStats(invoices), [invoices]);

  return (
    <StatStrip
      items={[
        {
          label: "Paid this month",
          value: formatINR(stats.paidThisMonthAmount),
          helper: `${stats.paidThisMonthCount} collected`,
          tone: "success",
        },
        {
          label: "Paid invoices",
          value: formatINR(stats.paidAllTimeAmount),
          helper: `${stats.paidAllTimeCount} invoice${stats.paidAllTimeCount === 1 ? "" : "s"} paid`,
        },
        { label: "Sent", value: String(stats.emailedCount), helper: "Issued to clients" },
        {
          label: "Average invoice",
          value: formatINR(stats.averageInvoiceAmount),
          helper: "Across paid invoices",
        },
      ]}
    />
  );
}
