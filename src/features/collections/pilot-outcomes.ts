import { computeSettlement } from "@/features/invoices/settlement";

export interface PilotBaseline {
  invoice_id: string;
  organization_id: string;
  enrolled_at: string;
  enrolled_by: string | null;
  currency: string;
  total_amount: number;
  credited_amount: number;
  tds_applicable: boolean;
  tds_expected_amount: number;
  cash_received: number;
  tds_recorded: number;
  prior_payment_ids: string[];
}

export interface OutcomeLedgerRow { id: string; invoice_id: string; amount: number; tds_amount: number; currency: string; paid_at: string; created_at: string }
export interface OutcomeInvoice { id: string; currency: string; status: string; total_amount: number; credited_amount: number | null; payment_amount: number | null; tds_deducted_amount: number | null; tds_applicable: boolean; tds_expected_amount: number | null }
export const OUTCOME_WINDOWS = [14, 30, 60] as const;
const DAY = 86_400_000;
const cents = (n: number) => Math.round(n * 100);
const validMoney = (n: number) => Number.isFinite(n) && n >= 0 && Number.isSafeInteger(cents(n));
const sum = (values: number[]) => values.reduce((a, b) => a + cents(b), 0) / 100;

type Unavailable = { status: "unavailable"; reason: "no_baseline" | "inconsistent_ledger" | "cancelled"; currency: string; initialCash: number | null };
export type PilotOutcome = Unavailable | { status: "measured"; currency: string; initialCash: number; postEnrolmentCash: number; windows: { days: number; mature: boolean; cash: number | null }[] };

/** Observational cash, not incremental recovery attributable to Stackivo. No
 * TDS, credit, promise, or paid-status inference qualifies as cash receipt. */
export function measurePilotOutcome(baseline: PilotBaseline | null, invoice: OutcomeInvoice, rows: readonly OutcomeLedgerRow[], asOf: string): PilotOutcome {
  if (!baseline) return { status: "unavailable", reason: "no_baseline", currency: invoice.currency, initialCash: null };
  const b = baseline;
  const enrolled = Date.parse(b.enrolled_at), observed = Date.parse(asOf);
  const money = [b.total_amount, b.credited_amount, b.tds_expected_amount, b.cash_received, b.tds_recorded];
  const initial = money.every(validMoney) ? computeSettlement({ total: b.total_amount, credited: b.credited_amount, tdsApplicable: b.tds_applicable, tdsExpected: b.tds_expected_amount, payments: [{ amount: b.cash_received, tdsAmount: b.tds_recorded }] }).payableNow : null;
  const unavailable = (reason: Unavailable["reason"]): Unavailable => ({ status: "unavailable", reason, currency: b.currency, initialCash: initial });
  if (b.invoice_id !== invoice.id || b.currency !== invoice.currency || !Number.isFinite(enrolled) || !Number.isFinite(observed) || observed < enrolled || initial === null || initial <= 0 || new Set(b.prior_payment_ids).size !== b.prior_payment_ids.length || ![invoice.total_amount, invoice.credited_amount ?? 0, invoice.payment_amount ?? 0, invoice.tds_deducted_amount ?? 0, invoice.tds_expected_amount ?? 0].every(validMoney)) return unavailable("inconsistent_ledger");
  if (invoice.status === "cancelled") return unavailable("cancelled");
  if (rows.some((r) => r.invoice_id !== invoice.id || r.currency !== b.currency || !validMoney(r.amount) || !validMoney(r.tds_amount) || !Number.isFinite(Date.parse(r.paid_at)) || !Number.isFinite(Date.parse(r.created_at)) || Date.parse(r.created_at) > observed) || new Set(rows.map((r) => r.id)).size !== rows.length) return unavailable("inconsistent_ledger");
  const priorIds = new Set(b.prior_payment_ids);
  const prior = rows.filter((r) => priorIds.has(r.id));
  if (prior.length !== priorIds.size || cents(sum(prior.map((r) => r.amount))) !== cents(b.cash_received) || cents(sum(prior.map((r) => r.tds_amount))) !== cents(b.tds_recorded)) return unavailable("inconsistent_ledger");
  const totalCash = sum(rows.map((r) => r.amount)), totalTds = sum(rows.map((r) => r.tds_amount));
  if (!validMoney(totalCash) || !validMoney(totalTds) || cents(totalCash) !== cents(invoice.payment_amount ?? 0) || cents(totalTds) !== cents(invoice.tds_deducted_amount ?? 0)) return unavailable("inconsistent_ledger");

  const newRows = rows.filter((r) => !priorIds.has(r.id) && Date.parse(r.created_at) > enrolled && Date.parse(r.paid_at) > enrolled && Date.parse(r.paid_at) <= observed);
  const current = computeSettlement({ total: invoice.total_amount, credited: invoice.credited_amount ?? 0, tdsApplicable: invoice.tds_applicable, tdsExpected: invoice.tds_expected_amount ?? 0, payments: rows.map((r) => ({ amount: r.amount, tdsAmount: r.tds_amount })) });
  if (invoice.status === "paid" && !current.settled) return unavailable("inconsistent_ledger");
  // Conservative: exclude potential overpayment/refund, even if no refund has
  // yet been issued. Later credits can reduce the reported historical amount.
  const cap = Math.max(0, Math.min(initial, totalCash - b.cash_received - current.refundDue));
  const cashBy = (end: number) => Math.round(Math.min(cap, sum(newRows.filter((r) => Date.parse(r.paid_at) <= end).map((r) => r.amount))) * 100) / 100;
  return { status: "measured", currency: b.currency, initialCash: initial, postEnrolmentCash: cashBy(observed), windows: OUTCOME_WINDOWS.map((days) => ({ days, mature: observed >= enrolled + days * DAY, cash: observed >= enrolled + days * DAY ? cashBy(enrolled + days * DAY) : null })) };
}
