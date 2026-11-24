/**
 * MSME delayed-payment protection (MSMED Act, 2006, Chapter V).
 *
 * Applies only when the SUPPLIER (the Stackivo user) is a micro or small
 * enterprise with Udyam registration. The buyer must pay:
 *   - within the agreed period, which may not exceed 45 days, or
 *   - within 15 days when nothing was agreed in writing,
 * counted from the day of acceptance (or deemed acceptance) of the service.
 *
 * Late payment carries compound interest with MONTHLY RESTS at THREE TIMES
 * the bank rate notified by the RBI (s. 16), from the "appointed day" (the
 * day after the period ends). The buyer also loses the expense deduction
 * until it actually pays (old s. 43B(h), now s. 37(2)(g) of the 2025 Act),
 * which is the strongest lever in a demand notice.
 *
 * Interest here is a GUIDE for reminders and demand-notice drafts, not a
 * legal computation: which bank rate applies when it changes mid-delay is
 * not settled in our sources, so we use the rate in force on the appointed
 * day and say so.
 */

import { addDays, assertIsoDate, daysBetween, inEffect, type IsoDate } from "./dates";
import type { SourceKey } from "./sources";

export const MSME_LIMITS = {
  /** Max credit period that may be agreed in writing. */
  maxAgreedDays: 45,
  /** Period when no written agreement exists. */
  defaultDays: 15,
  /** Multiplier on the RBI bank rate (s. 16). */
  bankRateMultiplier: 3,
  sources: ["msmed"] as SourceKey[],
} as const;

export interface BankRatePeriod {
  ratePct: number;
  effectiveFrom: IsoDate;
  effectiveTo: IsoDate | null;
}

/**
 * RBI bank rate history (bank rate = repo + 0.25 under the corridor).
 * UPDATE AFTER EACH MPC MEETING — next: 2–4 Dec 2026.
 */
export const BANK_RATE_HISTORY: readonly BankRatePeriod[] = [
  { ratePct: 5.5, effectiveFrom: "2025-12-05", effectiveTo: "2026-10-06" },
  { ratePct: 5.75, effectiveFrom: "2026-10-07", effectiveTo: null },
];
export const BANK_RATE_SOURCES: SourceKey[] = ["bankRate"];

export function bankRateOn(date: IsoDate): number | null {
  assertIsoDate(date);
  return BANK_RATE_HISTORY.find((p) => inEffect(date, p.effectiveFrom, p.effectiveTo))?.ratePct ?? null;
}

export interface MsmeTermsInput {
  /** Day the client accepted (or is deemed to have accepted) the service. */
  acceptanceDate: IsoDate;
  /** Credit period agreed IN WRITING (quote, contract or invoice terms), if any. */
  agreedDays: number | null;
}

export interface MsmeTerms {
  /** Last day the buyer may pay without interest. */
  dueDate: IsoDate;
  /** The period actually applied (agreed days capped at 45, or 15). */
  appliedDays: number;
  /** True when the user's agreed days were above 45 and got capped. */
  capped: boolean;
}

export function msmeTerms(input: MsmeTermsInput): MsmeTerms {
  assertIsoDate(input.acceptanceDate);
  if (input.agreedDays !== null && !(Number.isInteger(input.agreedDays) && input.agreedDays >= 0)) {
    throw new Error("agreedDays must be a whole number of days");
  }
  const agreed = input.agreedDays;
  const appliedDays =
    agreed === null ? MSME_LIMITS.defaultDays : Math.min(agreed, MSME_LIMITS.maxAgreedDays);
  return {
    dueDate: addDays(input.acceptanceDate, appliedDays),
    appliedDays,
    capped: agreed !== null && agreed > MSME_LIMITS.maxAgreedDays,
  };
}

export interface MsmeInterest {
  /** Day interest starts (day after the due date). */
  appointedDay: IsoDate;
  daysLate: number;
  bankRatePct: number;
  annualRatePct: number;
  interest: number;
  /** Principal + interest. */
  totalDue: number;
  isGuide: true;
}

/**
 * Compound interest with monthly rests on `principal` from the appointed
 * day to `asOf` (inclusive). Whole months compound; the remaining days
 * accrue simple interest within the last month. Returns null when not late
 * or when no bank rate is known for the appointed day.
 */
export function msmeInterest(principal: number, dueDate: IsoDate, asOf: IsoDate): MsmeInterest | null {
  assertIsoDate(dueDate);
  assertIsoDate(asOf);
  if (!(principal > 0)) return null;
  const appointedDay = addDays(dueDate, 1);
  const daysLate = daysBetween(dueDate, asOf);
  if (daysLate <= 0) return null;

  const bankRatePct = bankRateOn(appointedDay);
  if (bankRatePct === null) return null;
  const annualRatePct = bankRatePct * MSME_LIMITS.bankRateMultiplier;
  const monthly = annualRatePct / 100 / 12;

  // Count whole months from the appointed day, then the leftover days.
  let months = 0;
  let cursor = appointedDay;
  for (;;) {
    const next = addMonths(cursor, 1);
    if (next > addDays(asOf, 1)) break;
    months += 1;
    cursor = next;
  }
  const leftoverDays = daysBetween(cursor, addDays(asOf, 1));
  const compounded = principal * Math.pow(1 + monthly, months);
  const withDays = compounded * (1 + (annualRatePct / 100) * (leftoverDays / 365));
  const interest = Math.round((withDays - principal) * 100) / 100;

  return {
    appointedDay,
    daysLate,
    bankRatePct,
    annualRatePct,
    interest,
    totalDue: Math.round((principal + interest) * 100) / 100,
    isGuide: true,
  };
}

/** Same day next month, clamped to month end (31 Jan + 1 month → 28/29 Feb). */
function addMonths(date: IsoDate, n: number): IsoDate {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7)) - 1 + n;
  const d = Number(date.slice(8, 10));
  const ty = y + Math.floor(m / 12);
  const tm = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return `${ty}-${String(tm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** Validates the Udyam Registration Number format: UDYAM-XX-00-0000000. */
export function isValidUdyamNumber(value: string): boolean {
  return /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(value.trim().toUpperCase());
}
