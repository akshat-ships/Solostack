"use client";

import * as React from "react";
import { CalendarCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/format";
import { Switch } from "@/components/ui/switch";
import { InvoiceTotalsBreakdown } from "./invoice-totals";
import type { InvoiceTotals } from "../../schema";
import type { TdsPreview } from "./use-tds-preview";

interface InvoiceSummaryCardProps {
  totals: InvoiceTotals;
  gstRate: number;
  taxMode: "intra" | "inter";
  currency?: string;
  dueDate?: string;
  tds?: TdsPreview;
}

/**
 * Reusable summary card shown in the sticky sidebar while creating an invoice.
 * Pure presentational — pure function of `(totals, gstRate, taxMode)`.
 */
export function InvoiceSummaryCard({
  totals,
  gstRate,
  taxMode,
  currency = "INR",
  dueDate,
  tds,
}: InvoiceSummaryCardProps) {
  const dueDateLabel = dueDate
    ? new Date(dueDate).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div>
          <p className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
            Invoice summary
          </p>
          <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight">
            {formatMoney(totals.total, currency)}
          </p>
        </div>

        <InvoiceTotalsBreakdown
          totals={totals}
          gstRate={gstRate}
          taxMode={taxMode}
          currency={currency}
          tds={tds?.enabled ? tds : null}
        />

        {tds?.available && (
          <div className="space-y-1.5 rounded-lg border p-3">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="invoice-tds" className="text-sm font-medium">
                Client deducts TDS
              </label>
              <Switch id="invoice-tds" checked={tds.enabled} onCheckedChange={tds.setEnabled} />
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {tds.enabled
                ? "The invoice asks for the net amount. TDS is an estimate — the client decides the final deduction and issues a Form 16A."
                : "Turn on if this client deducts TDS before paying."}
            </p>
          </div>
        )}

        {dueDateLabel && (
          <div className="flex items-center justify-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-micro font-semibold uppercase tracking-wider text-success">
            <CalendarCheck className="h-3.5 w-3.5" />
            Due on {dueDateLabel}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
