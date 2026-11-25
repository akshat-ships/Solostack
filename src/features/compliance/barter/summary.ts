/**
 * Barter log maths (Track 1.7). Pure — tested in barter.test.ts.
 *
 *   Income: benefits KEPT are income at fair value. Returned items aren't.
 *   TDS: a business giving one person benefits over ₹20,000 in a financial
 *        year must ensure 10% TDS (s. 393(1) Table Sl. 8(iv), formerly 194R).
 *        We show, per brand, whether that line was crossed, so the user knows
 *        to look for it in Form 26AS / AIS.
 *   GST: a registered creator should raise a tax invoice for the promotion
 *        at open market value (CGST Rule 27) — we flag kept deals with no
 *        linked invoice.
 */

import { financialYearOf } from "@/features/compliance/rules";

export const BENEFIT_TDS = { thresholdPerYear: 20_000, ratePct: 10, section: "s. 393(1) Table Sl. 8(iv) (formerly 194R)" } as const;

export type BarterKind = "product" | "service" | "travel" | "voucher" | "event" | "other";

export const BARTER_KINDS: ReadonlyArray<{ value: BarterKind; label: string }> = [
  { value: "product", label: "Product" },
  { value: "service", label: "Service" },
  { value: "travel", label: "Trip / stay" },
  { value: "voucher", label: "Voucher / gift card" },
  { value: "event", label: "Event access" },
  { value: "other", label: "Other" },
];

export interface BarterEntry {
  id: string;
  brandName: string;
  clientId: string | null;
  receivedOn: string;
  kind: BarterKind;
  description: string;
  fairValue: number;
  kept: boolean;
  tdsAmount: number;
  invoiceId: string | null;
}

export interface BrandSummary {
  key: string;
  brandName: string;
  deals: number;
  keptValue: number;
  overThreshold: boolean;
  /** 10% of kept value when over the threshold — what the brand should have deducted/paid. */
  expectedTds: number;
  tdsRecorded: number;
}

export interface BarterSummary {
  financialYear: string;
  deals: number;
  keptValue: number;
  returnedValue: number;
  brands: BrandSummary[];
  /** Kept deals without a linked GST invoice (only meaningful when GST-registered). */
  withoutInvoice: number;
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function summarizeBarter(entries: BarterEntry[], financialYear: string): BarterSummary {
  const inYear = entries.filter((e) => financialYearOf(e.receivedOn) === financialYear);
  const byBrand = new Map<string, BrandSummary>();
  let kept = 0;
  let returned = 0;
  let withoutInvoice = 0;

  for (const e of inYear) {
    const key = e.clientId ?? `name:${e.brandName.trim().toLowerCase()}`;
    const b = byBrand.get(key) ?? {
      key,
      brandName: e.brandName,
      deals: 0,
      keptValue: 0,
      overThreshold: false,
      expectedTds: 0,
      tdsRecorded: 0,
    };
    b.deals += 1;
    b.tdsRecorded = r2(b.tdsRecorded + e.tdsAmount);
    if (e.kept) {
      b.keptValue = r2(b.keptValue + e.fairValue);
      kept += e.fairValue;
      if (!e.invoiceId) withoutInvoice += 1;
    } else {
      returned += e.fairValue;
    }
    byBrand.set(key, b);
  }

  for (const b of byBrand.values()) {
    b.overThreshold = b.keptValue > BENEFIT_TDS.thresholdPerYear;
    b.expectedTds = b.overThreshold ? r2((b.keptValue * BENEFIT_TDS.ratePct) / 100) : 0;
  }

  return {
    financialYear,
    deals: inYear.length,
    keptValue: r2(kept),
    returnedValue: r2(returned),
    brands: [...byBrand.values()].sort((a, b) => b.keptValue - a.keptValue),
    withoutInvoice,
  };
}

function csvCell(v: string | number | null): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildBarterCsv(entries: BarterEntry[], invoiceNumbers: Map<string, string>): string {
  const head = ["Received on", "Brand", "What", "Kind", "Fair value (INR)", "Kept", "TDS by brand", "GST invoice"];
  const rows = entries.map((e) =>
    [
      e.receivedOn,
      e.brandName,
      e.description,
      BARTER_KINDS.find((k) => k.value === e.kind)?.label ?? e.kind,
      e.fairValue.toFixed(2),
      e.kept ? "Yes" : "Returned",
      e.tdsAmount.toFixed(2),
      e.invoiceId ? (invoiceNumbers.get(e.invoiceId) ?? "linked") : "",
    ]
      .map(csvCell)
      .join(","),
  );
  return "﻿" + [head.join(","), ...rows].join("\r\n") + "\r\n";
}
