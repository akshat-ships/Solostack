/**
 * GST return due dates (Track 1.6). Pure.
 *
 *   GSTR-1   monthly: 11th of next month · QRMP: 13th of the month after the quarter
 *   GSTR-3B  monthly: 20th of next month · QRMP: 22nd (Category X states) or
 *            24th (Category Y) of the month after the quarter
 *
 * Source: SOURCES.gstReturnDates. The government extends these often; the UI
 * says "check the GST portal for extensions".
 */

import type { IsoDate } from "./dates";

export type GstFilingFrequency = "monthly" | "quarterly";

/** State codes whose QRMP GSTR-3B is due on the 22nd ("Category X"); everyone else 24th. */
export const QRMP_CATEGORY_X_STATES: ReadonlySet<string> = new Set([
  "22", // Chhattisgarh
  "23", // Madhya Pradesh
  "24", // Gujarat
  "25", // Daman & Diu (merged)
  "26", // Dadra & Nagar Haveli and Daman & Diu
  "27", // Maharashtra
  "29", // Karnataka
  "30", // Goa
  "31", // Lakshadweep
  "32", // Kerala
  "33", // Tamil Nadu
  "34", // Puducherry
  "35", // Andaman & Nicobar Islands
  "36", // Telangana
  "37", // Andhra Pradesh
]);

export interface GstReturnDue {
  form: "GSTR-1" | "GSTR-3B";
  /** Human period label, e.g. "Nov 2026" or "Oct–Dec 2026". */
  period: string;
  /** First day of the period. */
  periodStart: IsoDate;
  dueDate: IsoDate;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

function nextMonth(y: number, m: number): [number, number] {
  return m === 12 ? [y + 1, 1] : [y, m + 1];
}

/** The returns whose due date falls on/after `asOf`, soonest first, up to `count`. */
export function upcomingGstReturns(args: {
  asOf: IsoDate;
  frequency: GstFilingFrequency;
  stateCode: string | null;
  count?: number;
}): GstReturnDue[] {
  const out: GstReturnDue[] = [];
  const [ay, am] = [Number(args.asOf.slice(0, 4)), Number(args.asOf.slice(5, 7))];
  // Start two periods back so returns for a period that ended recently are included.
  let y = ay;
  let m = am - 3;
  while (m < 1) {
    m += 12;
    y -= 1;
  }
  for (let i = 0; i < 18; i += 1) {
    if (args.frequency === "monthly") {
      const [ny, nm] = nextMonth(y, m);
      const period = `${MONTHS[m - 1]} ${y}`;
      out.push({ form: "GSTR-1", period, periodStart: iso(y, m, 1), dueDate: iso(ny, nm, 11) });
      out.push({ form: "GSTR-3B", period, periodStart: iso(y, m, 1), dueDate: iso(ny, nm, 20) });
    } else if (m % 3 === 0) {
      // m is the last month of a quarter (Mar, Jun, Sep, Dec).
      const [ny, nm] = nextMonth(y, m);
      const period = `${MONTHS[m - 3]}–${MONTHS[m - 1]} ${y}`;
      const day3b = args.stateCode && QRMP_CATEGORY_X_STATES.has(args.stateCode) ? 22 : 24;
      out.push({ form: "GSTR-1", period, periodStart: iso(y, m - 2, 1), dueDate: iso(ny, nm, 13) });
      out.push({ form: "GSTR-3B", period, periodStart: iso(y, m - 2, 1), dueDate: iso(ny, nm, day3b) });
    }
    [y, m] = nextMonth(y, m);
  }
  return out
    .filter((r) => r.dueDate >= args.asOf)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.form.localeCompare(b.form))
    .slice(0, args.count ?? 4);
}

/** GST registration thresholds for services (aggregate turnover in a financial year). */
export const GST_REGISTRATION_THRESHOLDS = {
  servicesDefault: 2_000_000,
  /** Manipur, Mizoram, Nagaland, Tripura (state codes 14, 15, 13, 16). */
  servicesSpecialCategory: 1_000_000,
  specialCategoryStates: new Set(["13", "14", "15", "16"]),
  eInvoicing: 50_000_000,
  sources: ["gstThresholds", "rule46"] as const,
};

export function gstRegistrationThreshold(stateCode: string | null): number {
  return stateCode && GST_REGISTRATION_THRESHOLDS.specialCategoryStates.has(stateCode)
    ? GST_REGISTRATION_THRESHOLDS.servicesSpecialCategory
    : GST_REGISTRATION_THRESHOLDS.servicesDefault;
}
