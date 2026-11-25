/**
 * Invoice settlement maths — pure, unit-tested, used by every payment path
 * (manual, Razorpay checkout verify, Razorpay webhook, UPI Smart Collect).
 *
 * An invoice is SETTLED when cash received + TDS deducted by the client
 * covers the invoice total. TDS is money the client pays to the government
 * on the freelancer's behalf, so it settles the invoice just like cash.
 *
 * Before this module each path decided "paid" on its own, and the online
 * paths set payment_amount = invoice total regardless of what was actually
 * received.
 */

/** Paisa tolerance for rounding between gateway amounts and invoice totals. */
export const SETTLEMENT_EPSILON = 0.01;

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export interface SettlementInput {
  /** Invoice total including GST. */
  total: number;
  /** Ledger rows recorded so far. */
  payments: ReadonlyArray<{ amount: number; tdsAmount: number }>;
  /** Invoice expects the client to deduct TDS. */
  tdsApplicable: boolean;
  /** Estimated TDS for the whole invoice. */
  tdsExpected: number;
  /** Issued credit notes against the invoice (Track 1.4). Reduces what is owed. */
  credited?: number;
}

export interface Settlement {
  /** Invoice total minus credit notes: what the client actually owes. */
  total: number;
  /** Invoice total as issued. */
  invoiceTotal: number;
  credited: number;
  /** Cash + TDS exceed what is owed after credit notes: a refund is due. */
  refundDue: number;
  cashReceived: number;
  tdsRecorded: number;
  /** total − (cash + TDS), never below 0. */
  balance: number;
  /** TDS still expected to be deducted (0 when not applicable). */
  tdsOutstanding: number;
  /**
   * What the client should pay NOW in cash: the balance minus the TDS they are
   * still expected to deduct. This is the amount for payment links and UPI.
   */
  payableNow: number;
  settled: boolean;
  status: "unpaid" | "partially_paid" | "paid";
}

export function computeSettlement(input: SettlementInput): Settlement {
  const invoiceTotal = round2(Math.max(0, input.total));
  const credited = round2(Math.min(invoiceTotal, Math.max(0, input.credited ?? 0)));
  const total = round2(invoiceTotal - credited);
  // TDS is a share of the value; a credit note shrinks it pro rata.
  const tdsExpectedNet =
    invoiceTotal > 0 ? round2(Math.max(0, input.tdsExpected) * (total / invoiceTotal)) : 0;
  const cashReceived = round2(input.payments.reduce((s, p) => s + Math.max(0, p.amount), 0));
  const tdsRecorded = round2(input.payments.reduce((s, p) => s + Math.max(0, p.tdsAmount), 0));
  const covered = round2(cashReceived + tdsRecorded);
  const balance = round2(Math.max(0, total - covered));
  const settled = balance <= SETTLEMENT_EPSILON;

  const tdsOutstanding = input.tdsApplicable
    ? round2(Math.min(balance, Math.max(0, tdsExpectedNet - tdsRecorded)))
    : 0;
  const payableNow = settled ? 0 : round2(Math.max(0, balance - tdsOutstanding));

  return {
    total,
    invoiceTotal,
    credited,
    refundDue: round2(Math.max(0, covered - total)),
    cashReceived,
    tdsRecorded,
    balance: settled ? 0 : balance,
    tdsOutstanding: settled ? 0 : tdsOutstanding,
    payableNow,
    settled,
    status: settled ? "paid" : covered + credited > SETTLEMENT_EPSILON ? "partially_paid" : "unpaid",
  };
}

/**
 * How much TDS to record alongside an ONLINE payment.
 *
 * Online, the client pays `payableNow` (the net after expected TDS). When the
 * cash they paid covers that net, we infer they deducted the outstanding TDS
 * and record it, with the certificate marked pending. If they paid less than
 * the net, it's a part-payment and we record no TDS yet.
 */
export function inferTdsForOnlinePayment(before: Settlement, cashPaid: number): number {
  if (before.tdsOutstanding <= 0) return 0;
  return cashPaid + SETTLEMENT_EPSILON >= before.payableNow ? before.tdsOutstanding : 0;
}

/**
 * Settlement from the invoice's SUMMARY columns (payment_amount = cash so far,
 * tds_deducted_amount = TDS so far). For list/analytics code that reads
 * invoices in bulk and can't load each ledger. The payment paths keep these
 * columns in step with the ledger.
 */
export function settlementFromSummary(row: {
  total_amount: number | string | null;
  payment_amount?: number | string | null;
  tds_applicable?: boolean | null;
  tds_expected_amount?: number | string | null;
  tds_deducted_amount?: number | string | null;
  credited_amount?: number | string | null;
  status?: string | null;
}): Settlement {
  const total = Number(row.total_amount) || 0;
  const credited = Number(row.credited_amount) || 0;
  if (row.status === "paid") {
    return computeSettlement({ total, credited, payments: [{ amount: Math.max(0, total - credited), tdsAmount: 0 }], tdsApplicable: false, tdsExpected: 0 });
  }
  return computeSettlement({
    total,
    payments: [
      { amount: Number(row.payment_amount) || 0, tdsAmount: Number(row.tds_deducted_amount) || 0 },
    ],
    tdsApplicable: Boolean(row.tds_applicable),
    tdsExpected: Number(row.tds_expected_amount) || 0,
    credited,
  });
}
