/**
 * TDS (tax deducted at source) that a CLIENT deducts from a freelancer's
 * payment.
 *
 * Stackivo never deducts or files TDS — the client does. We only ESTIMATE it
 * so the freelancer knows the net amount to expect, and TRACK it so they can
 * reconcile against their tax statement later. Every figure here is a guide.
 *
 * From 1 Apr 2026 the Income-tax Act, 2025 applies: old section numbers
 * (194J etc.) no longer exist and quoting them can fail validation, so the
 * product labels TDS with the new section and shows the old one only as a
 * "formerly" hint. The trigger date is the earlier of payment or credit in
 * the client's books; for an invoice we use the invoice issue date.
 */

import { inEffect, type IsoDate, assertIsoDate } from "./dates";
import type { SourceKey } from "./sources";

export type TdsKind = "professional" | "technical";

export interface TdsRule {
  kind: TdsKind;
  /** Section to quote, e.g. "393(1) Table Sl. 6(iii)". */
  section: string;
  /** The old 1961-Act section, for "formerly" hints only. */
  legacySection: string;
  ratePct: number;
  /** Aggregate per client per tax year below which TDS usually isn't deducted. */
  thresholdInr: number;
  effectiveFrom: IsoDate;
  effectiveTo: IsoDate | null;
  /** Sources disagree on part of this rule: show as a guide, never enforce. */
  disputed: boolean;
  disputeNote?: string;
  sources: SourceKey[];
}

export const TDS_RULES: readonly TdsRule[] = [
  // --- Income-tax Act, 1961 (invoices issued before 1 Apr 2026) ----------
  {
    kind: "professional",
    section: "194J(b)",
    legacySection: "194J(b)",
    ratePct: 10,
    thresholdInr: 50_000,
    effectiveFrom: "2025-04-01",
    effectiveTo: "2026-03-31",
    disputed: false,
    sources: ["tdsRates2026"],
  },
  {
    kind: "technical",
    section: "194J(a)",
    legacySection: "194J(a)",
    ratePct: 2,
    thresholdInr: 50_000,
    effectiveFrom: "2025-04-01",
    effectiveTo: "2026-03-31",
    disputed: false,
    sources: ["tdsRates2026"],
  },
  // --- Income-tax Act, 2025 (from 1 Apr 2026) ----------------------------
  {
    kind: "professional",
    section: "393(1) Table Sl. 6(iii)",
    legacySection: "194J(b)",
    ratePct: 10,
    thresholdInr: 50_000,
    effectiveFrom: "2026-04-01",
    effectiveTo: null,
    disputed: true,
    disputeNote:
      "Most sources give a ₹50,000 yearly threshold; one still lists ₹30,000. Clients may deduct below the threshold.",
    sources: ["ita2025", "itdTdsFaq", "tdsRates2026", "tdsThresholdDispute", "tdsExcludesGst"],
  },
  {
    kind: "technical",
    section: "393(1) Table Sl. 6(iii)",
    legacySection: "194J(a)",
    ratePct: 2,
    thresholdInr: 50_000,
    effectiveFrom: "2026-04-01",
    effectiveTo: null,
    disputed: false,
    sources: ["ita2025", "tdsRates2026", "tdsExcludesGst"],
  },
];

export function tdsRuleFor(kind: TdsKind, date: IsoDate): TdsRule | null {
  assertIsoDate(date);
  return TDS_RULES.find((r) => r.kind === kind && inEffect(date, r.effectiveFrom, r.effectiveTo)) ?? null;
}

/** Human label for invoices and UI: "Sec 393(1) Table Sl. 6(iii) (formerly 194J(b))". */
export function tdsSectionLabel(rule: TdsRule): string {
  return rule.section === rule.legacySection
    ? `Sec ${rule.section}`
    : `Sec ${rule.section} (formerly ${rule.legacySection})`;
}

export interface TdsEstimateInput {
  kind: TdsKind;
  /** Invoice issue date. */
  date: IsoDate;
  /** Taxable value EXCLUDING GST (TDS is computed on the value before GST when GST is shown separately). */
  taxableValue: number;
  /** Total payable INCLUDING GST. */
  invoiceTotal: number;
  /** Override when the client told the user a different rate (e.g. a lower-deduction certificate). */
  ratePctOverride?: number | null;
}

export interface TdsEstimate {
  rule: TdsRule;
  ratePct: number;
  base: number;
  tdsAmount: number;
  netReceivable: number;
  sectionLabel: string;
  /** Show "estimate — confirm with your client/CA". Always true by design. */
  isEstimate: true;
}

/** Money rounded to the paisa. */
function money(n: number): number {
  return Math.round(n * 100) / 100;
}

export function estimateTds(input: TdsEstimateInput): TdsEstimate | null {
  const rule = tdsRuleFor(input.kind, input.date);
  if (!rule) return null;
  if (!(input.taxableValue >= 0) || !(input.invoiceTotal >= 0)) {
    throw new Error("TDS estimate needs non-negative amounts");
  }
  const ratePct = input.ratePctOverride ?? rule.ratePct;
  if (!(ratePct >= 0 && ratePct <= 100)) throw new Error("TDS rate must be between 0 and 100");
  // TDS is rounded to the nearest rupee in practice (deductors round each
  // deduction); keep paisa precision out of the receivable to avoid
  // "short by 40 paise" mismatches.
  const tdsAmount = Math.round((input.taxableValue * ratePct) / 100);
  return {
    rule,
    ratePct,
    base: money(input.taxableValue),
    tdsAmount,
    netReceivable: money(input.invoiceTotal - tdsAmount),
    sectionLabel: tdsSectionLabel(rule),
    isEstimate: true,
  };
}
