/**
 * TDS snapshot stored on an invoice when it is created or edited (Track 1.2).
 * Pure — unit-tested in tds-snapshot.test.ts.
 *
 * TDS applies when the CLIENT is set to deduct TDS and the invoice is a
 * domestic INR invoice. The user can switch it off per invoice (e.g. the
 * client said this one is under the threshold). Amounts are estimates:
 * the client decides and deducts; we only track it.
 */

import { estimateTds, type TdsKind } from "@/features/compliance/rules";

export interface InvoiceTdsInput {
  client: { tdsApplicable: boolean; tdsKind: TdsKind; tdsRateOverride: number | null } | null;
  /** Per-invoice toggle from the form; undefined = follow the client setting. */
  invoiceToggle?: boolean;
  isForeign: boolean;
  currency: string;
  issueDate: string;
  /** Value before GST (subtotal − discount). */
  taxableValue: number;
  /** Invoice total including GST. */
  total: number;
}

export interface InvoiceTdsColumns {
  tds_applicable: boolean;
  tds_kind: TdsKind | null;
  tds_rate_pct: number | null;
  tds_section: string | null;
  tds_expected_amount: number;
}

const NONE: InvoiceTdsColumns = {
  tds_applicable: false,
  tds_kind: null,
  tds_rate_pct: null,
  tds_section: null,
  tds_expected_amount: 0,
};

export function computeInvoiceTds(input: InvoiceTdsInput): InvoiceTdsColumns {
  if (!input.client) return NONE;
  if (input.isForeign || input.currency.toUpperCase() !== "INR") return NONE;
  const wanted = input.invoiceToggle ?? input.client.tdsApplicable;
  if (!wanted) return NONE;

  const estimate = estimateTds({
    kind: input.client.tdsKind,
    date: input.issueDate,
    taxableValue: Math.max(0, input.taxableValue),
    invoiceTotal: Math.max(0, input.total),
    ratePctOverride: input.client.tdsRateOverride,
  });
  if (!estimate) return NONE; // no rule in force for that date

  return {
    tds_applicable: true,
    tds_kind: input.client.tdsKind,
    tds_rate_pct: estimate.ratePct,
    tds_section: estimate.sectionLabel,
    // Never more than the invoice total.
    tds_expected_amount: Math.min(estimate.tdsAmount, Math.max(0, input.total)),
  };
}
