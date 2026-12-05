import { OUTCOME_WINDOWS, type PilotOutcome } from "./pilot-outcomes";

export interface PilotCohortMember {
  id: string;
  organization_id: string;
  invoice_id: string | null;
  enrolled_at: string;
  currency: string;
  initial_cash: number;
}

export interface CohortWindow {
  days: number;
  matureCases: number;
  measuredCases: number;
  initialCash: number;
  observedCash: number | null;
  unavailableInitialCash: number;
  observedShare: number | null;
}
export interface CurrencyCohortReport {
  currency: string;
  enrolledCases: number;
  measuredCases: number;
  unavailableCases: number;
  detachedCases: number;
  cancelledCases: number;
  initialCash: number;
  observedCash: number | null;
  windows: CohortWindow[];
}

const DAY = 86_400_000;
function money(n: number): number {
  const c = Math.round(n * 100);
  if (!Number.isFinite(n) || n < 0 || !Number.isSafeInteger(c)) throw new Error("Invalid cohort amount");
  return c;
}
function add(a: number, b: number) {
  const c = money(a) + money(b);
  if (!Number.isSafeInteger(c)) throw new Error("Cohort amount exceeds safe precision");
  return c / 100;
}

/** Complete membership denominator; no success-only filtering or FX mixing.
 * Unknown mature outcomes suppress the percentage rather than counting as zero.
 * Results describe ledger observations, never intervention-attributable uplift. */
export function summarizePilotCohort(members: readonly PilotCohortMember[], outcomes: ReadonlyMap<string, PilotOutcome>, organizationId: string, asOf: string): CurrencyCohortReport[] {
  const observedAt = Date.parse(asOf);
  if (!Number.isFinite(observedAt)) throw new Error("Invalid observation date");
  const reports = new Map<string, CurrencyCohortReport>();
  const ids = new Set<string>();
  const linked = new Set<string>();
  for (const member of members) {
    const enrolled = Date.parse(member.enrolled_at);
    if (member.organization_id !== organizationId || ids.has(member.id) || (member.invoice_id !== null && linked.has(member.invoice_id)) || !member.currency || !Number.isFinite(enrolled) || enrolled > observedAt) throw new Error("Inconsistent cohort membership");
    ids.add(member.id);
    if (member.invoice_id) linked.add(member.invoice_id);
    money(member.initial_cash);
    let report = reports.get(member.currency);
    if (!report) {
      report = { currency: member.currency, enrolledCases: 0, measuredCases: 0, unavailableCases: 0, detachedCases: 0, cancelledCases: 0, initialCash: 0, observedCash: null, windows: OUTCOME_WINDOWS.map((days) => ({ days, matureCases: 0, measuredCases: 0, initialCash: 0, observedCash: null, unavailableInitialCash: 0, observedShare: null })) };
      reports.set(member.currency, report);
    }
    report.enrolledCases++;
    report.initialCash = add(report.initialCash, member.initial_cash);
    const outcome = member.invoice_id ? outcomes.get(member.invoice_id) : undefined;
    const measured = outcome?.status === "measured" && outcome.currency === member.currency && money(outcome.initialCash) === money(member.initial_cash) && member.initial_cash > 0 && money(outcome.postEnrolmentCash) <= money(member.initial_cash) ? outcome : null;
    if (measured) {
      report.measuredCases++;
      report.observedCash = add(report.observedCash ?? 0, measured.postEnrolmentCash);
    } else {
      report.unavailableCases++;
      if (!member.invoice_id) report.detachedCases++;
      if (outcome?.status === "unavailable" && outcome.reason === "cancelled") report.cancelledCases++;
    }
    for (const window of report.windows) {
      if (observedAt < enrolled + window.days * DAY) continue;
      window.matureCases++;
      window.initialCash = add(window.initialCash, member.initial_cash);
      const result = measured?.windows.find((w) => w.days === window.days);
      if (result?.mature && result.cash !== null && money(result.cash) <= money(measured!.postEnrolmentCash)) {
        window.measuredCases++;
        window.observedCash = add(window.observedCash ?? 0, result.cash);
      } else window.unavailableInitialCash = add(window.unavailableInitialCash, member.initial_cash);
    }
  }
  for (const report of reports.values()) for (const w of report.windows) {
    if (w.matureCases > 0 && w.matureCases === w.measuredCases && w.initialCash > 0 && w.observedCash !== null) w.observedShare = w.observedCash / w.initialCash;
  }
  return [...reports.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}
