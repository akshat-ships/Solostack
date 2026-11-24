/**
 * MSMED Act s. 16 interest claim on one invoice (Track 1.3). Pure.
 *
 * Interest runs from the appointed day (legal due date + 1) on every amount
 * not paid by the due date — including amounts paid late, up to the day they
 * were paid. So the claim is the sum of:
 *   - each late payment (cash + TDS), from the due date to its payment date
 *   - the balance still unpaid, from the due date to `asOf`
 * Each piece uses the compound monthly-rest maths in rules/msme.ts.
 */

import { daysBetween, msmeInterest } from "@/features/compliance/rules";

export interface MsmeClaimInput {
  msmeDueDate: string;
  asOf: string;
  /** Payments recorded against the invoice: cash + TDS, with the date paid (YYYY-MM-DD). */
  payments: ReadonlyArray<{ amount: number; paidOn: string }>;
  /** Balance still unpaid today (total − cash − TDS). */
  balance: number;
}

export interface MsmeClaimLine {
  kind: "late_payment" | "outstanding";
  principal: number;
  from: string;
  to: string;
  daysLate: number;
  interest: number;
}

export interface MsmeClaim {
  dueDate: string;
  daysOverdue: number;
  annualRatePct: number | null;
  bankRatePct: number | null;
  lines: MsmeClaimLine[];
  interest: number;
  /** Outstanding principal + all interest. */
  totalClaim: number;
  /** Always true: show as a guide, confirm with a CA/lawyer. */
  isGuide: true;
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function computeMsmeClaim(input: MsmeClaimInput): MsmeClaim {
  const lines: MsmeClaimLine[] = [];
  let bankRatePct: number | null = null;
  let annualRatePct: number | null = null;

  for (const p of input.payments) {
    if (!(p.amount > 0) || p.paidOn <= input.msmeDueDate) continue;
    const to = p.paidOn < input.asOf ? p.paidOn : input.asOf;
    const i = msmeInterest(p.amount, input.msmeDueDate, to);
    if (!i) continue;
    bankRatePct = i.bankRatePct;
    annualRatePct = i.annualRatePct;
    lines.push({ kind: "late_payment", principal: r2(p.amount), from: i.appointedDay, to, daysLate: i.daysLate, interest: i.interest });
  }

  if (input.balance > 0) {
    const i = msmeInterest(input.balance, input.msmeDueDate, input.asOf);
    if (i) {
      bankRatePct = i.bankRatePct;
      annualRatePct = i.annualRatePct;
      lines.push({ kind: "outstanding", principal: r2(input.balance), from: i.appointedDay, to: input.asOf, daysLate: i.daysLate, interest: i.interest });
    }
  }

  const interest = r2(lines.reduce((s, l) => s + l.interest, 0));
  return {
    dueDate: input.msmeDueDate,
    daysOverdue: Math.max(0, daysBetween(input.msmeDueDate, input.asOf)),
    annualRatePct,
    bankRatePct,
    lines,
    interest,
    totalClaim: r2(Math.max(0, input.balance) + interest),
    isGuide: true,
  };
}

/** Calendar date in India (YYYY-MM-DD) for a timestamp — payments and "today" are Indian dates. */
export function istDateOf(when: string | Date = new Date()): string {
  const d = typeof when === "string" ? new Date(when) : when;
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}
