/**
 * Date helpers for Indian tax periods. Dates are ISO `YYYY-MM-DD` strings
 * (calendar dates, no time zone), matching how invoices store them.
 */

export type IsoDate = string;

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function assertIsoDate(value: string): IsoDate {
  if (!ISO.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new Error(`Expected a YYYY-MM-DD date, got "${value}"`);
  }
  return value;
}

/** Financial / tax year label for a date: 2026-11-25 → "2026-27". */
export function financialYearOf(date: IsoDate): string {
  assertIsoDate(date);
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** First and last day of the financial year containing `date`. */
export function financialYearBounds(date: IsoDate): { start: IsoDate; end: IsoDate } {
  const start = Number(financialYearOf(date).slice(0, 4));
  return { start: `${start}-04-01`, end: `${start + 1}-03-31` };
}

export function addDays(date: IsoDate, days: number): IsoDate {
  assertIsoDate(date);
  const t = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  assertIsoDate(a);
  assertIsoDate(b);
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** True when `date` falls in [from, to] (to open-ended when null). */
export function inEffect(date: IsoDate, from: IsoDate, to: IsoDate | null): boolean {
  return date >= from && (to === null || date <= to);
}
