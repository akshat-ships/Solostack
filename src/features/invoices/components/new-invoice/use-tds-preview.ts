"use client";

import * as React from "react";
import { computeInvoiceTds } from "../../tds-snapshot";
import type { ClientRecord } from "@/features/clients/server";
import type { InvoiceTotals } from "../../schema";

export interface TdsPreview {
  /** The client can have TDS at all (domestic INR client). */
  available: boolean;
  enabled: boolean;
  amount: number;
  ratePct: number | null;
  section: string | null;
  netPayable: number;
  setEnabled: (next: boolean) => void;
  /** Value to send to the server: undefined = follow the client's setting. */
  payloadValue: boolean | undefined;
}

/**
 * Live TDS estimate for the invoice editor. Mirrors the server snapshot
 * (computeInvoiceTds) so what the user sees is what gets saved.
 */
export function useTdsPreview(args: {
  client: ClientRecord | null;
  issueDate: string | undefined;
  totals: InvoiceTotals;
  currency: string;
  /** Saved per-invoice value when editing. */
  initial?: boolean;
}): TdsPreview {
  const { client, issueDate, totals, currency, initial } = args;
  const [override, setOverride] = React.useState<boolean | undefined>(initial);
  // A different client resets the per-invoice choice to their default.
  const clientId = client?.id ?? null;
  const firstClient = React.useRef(clientId);
  React.useEffect(() => {
    if (firstClient.current !== clientId) {
      firstClient.current = clientId;
      setOverride(undefined);
    }
  }, [clientId]);

  const available = Boolean(client && !client.isForeign && currency.toUpperCase() === "INR");
  const date = issueDate && /^\d{4}-\d{2}-\d{2}$/.test(issueDate) ? issueDate : new Date().toISOString().slice(0, 10);
  const cols = available
    ? computeInvoiceTds({
        client: client
          ? { tdsApplicable: client.tdsApplicable, tdsKind: client.tdsKind, tdsRateOverride: client.tdsRateOverride }
          : null,
        invoiceToggle: override,
        isForeign: false,
        currency,
        issueDate: date,
        taxableValue: totals.taxableAmount,
        total: totals.total,
      })
    : null;

  const enabled = Boolean(cols?.tds_applicable);
  const amount = cols?.tds_expected_amount ?? 0;
  return {
    available,
    enabled,
    amount,
    ratePct: cols?.tds_rate_pct ?? null,
    section: cols?.tds_section ?? null,
    netPayable: Math.max(0, Math.round((totals.total - amount) * 100) / 100),
    setEnabled: (next) => setOverride(next),
    payloadValue: available ? (override ?? undefined) : undefined,
  };
}
