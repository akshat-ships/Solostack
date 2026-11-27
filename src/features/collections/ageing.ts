/**
 * Accounts receivable: ageing, who to chase today, and expected cash
 * (Track 2.3). Pure — no I/O, so it is unit-tested directly.
 *
 * Amounts are what the client still owes in cash now (Settlement.payableNow,
 * i.e. after any TDS they are expected to deduct). Totals are kept per
 * currency; nothing here converts currencies.
 */

export interface OpenInvoice {
  id: string;
  invoiceNumber: string;
  clientId: string | null;
  clientName: string;
  currency: string;
  issueDate: string;
  dueDate: string;
  /** Cash still payable now (after expected TDS). */
  outstanding: number;
  remindersPaused: boolean;
  clientRemindersPaused: boolean;
  lastReminderAt: string | null;
  pendingClaim: boolean;
  /** MSMED Act 45-day limit date, when the seller is MSME-registered. */
  msmeDueDate: string | null;
}

/** A settled invoice, used to learn how late each client usually pays. */
export interface PaidHistory {
  clientId: string | null;
  dueDate: string;
  paidOn: string;
}

export const AGEING_BUCKETS = [
  { key: "current", label: "Not yet due" },
  { key: "d1_30", label: "1–30 days" },
  { key: "d31_60", label: "31–60 days" },
  { key: "d61_90", label: "61–90 days" },
  { key: "d90_plus", label: "90+ days" },
] as const;
export type AgeingBucket = (typeof AGEING_BUCKETS)[number]["key"];

const DAY = 86_400_000;
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}
function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}
const round2 = (n: number) => Math.round(n * 100) / 100;

export function bucketFor(daysOverdue: number): AgeingBucket {
  if (daysOverdue <= 0) return "current";
  if (daysOverdue <= 30) return "d1_30";
  if (daysOverdue <= 60) return "d31_60";
  if (daysOverdue <= 90) return "d61_90";
  return "d90_plus";
}

export interface AgeingRow {
  currency: string;
  total: number;
  buckets: Record<AgeingBucket, number>;
  counts: Record<AgeingBucket, number>;
}

export function ageReceivables(invoices: OpenInvoice[], today: string): AgeingRow[] {
  const byCur = new Map<string, AgeingRow>();
  for (const inv of invoices) {
    if (inv.outstanding <= 0) continue;
    let row = byCur.get(inv.currency);
    if (!row) {
      const zero = () => Object.fromEntries(AGEING_BUCKETS.map((b) => [b.key, 0])) as Record<AgeingBucket, number>;
      row = { currency: inv.currency, total: 0, buckets: zero(), counts: zero() };
      byCur.set(inv.currency, row);
    }
    const b = bucketFor(daysBetween(inv.dueDate, today));
    row.buckets[b] = round2(row.buckets[b] + inv.outstanding);
    row.counts[b] += 1;
    row.total = round2(row.total + inv.outstanding);
  }
  // INR first, then the rest by size.
  return [...byCur.values()].sort((a, b) => (a.currency === "INR" ? -1 : b.currency === "INR" ? 1 : b.total - a.total));
}

/**
 * Median days late per client (negative = pays early), from paid history.
 * Needs at least 2 paid invoices to say anything about a client.
 */
export function clientPaymentLag(history: PaidHistory[]): Map<string, number> {
  const per = new Map<string, number[]>();
  for (const h of history) {
    if (!h.clientId) continue;
    const arr = per.get(h.clientId) ?? [];
    arr.push(daysBetween(h.dueDate, h.paidOn));
    per.set(h.clientId, arr);
  }
  const out = new Map<string, number>();
  for (const [id, arr] of per) {
    if (arr.length < 2) continue;
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    const median = s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
    out.set(id, Math.max(-30, Math.min(120, median)));
  }
  return out;
}

export interface ExpectedCash {
  currency: string;
  thisWeek: number;
  thisMonth: number;
  later: number;
  /** Invoices already past their expected date: the forecast can't place them. */
  stuck: number;
  /**
   * Recently overdue (≤7 days) from clients with no payment history: no basis
   * to call them "likely this week" — they showed up as ₹1.4L likely for a
   * brand-new client who had never paid anything.
   */
  unplaced: number;
}

/**
 * When each open invoice is likely to be paid: its due date plus the
 * client's usual lateness. Overdue invoices already past that date count as
 * "stuck" — chasing them is the only way to get them into the forecast.
 */
export function expectedCash(invoices: OpenInvoice[], lag: Map<string, number>, today: string): ExpectedCash[] {
  const byCur = new Map<string, ExpectedCash>();
  for (const inv of invoices) {
    if (inv.outstanding <= 0) continue;
    const row = byCur.get(inv.currency) ?? { currency: inv.currency, thisWeek: 0, thisMonth: 0, later: 0, stuck: 0, unplaced: 0 };
    byCur.set(inv.currency, row);
    const known = Boolean(inv.clientId && lag.has(inv.clientId));
    const expected = addDays(inv.dueDate, (inv.clientId && lag.get(inv.clientId)) || 0);
    const d = daysBetween(today, expected);
    const key =
      d < -7 ? "stuck" : d < 0 && !known ? "unplaced" : d <= 7 ? "thisWeek" : d <= 30 ? "thisMonth" : "later";
    row[key] = round2(row[key] + inv.outstanding);
  }
  return [...byCur.values()].sort((a, b) => (a.currency === "INR" ? -1 : b.currency === "INR" ? 1 : 0));
}

export type ChaseReason =
  | { kind: "claim"; label: string }
  | { kind: "msme"; label: string }
  | { kind: "overdue"; label: string }
  | { kind: "due_today"; label: string };

export interface ChaseItem {
  invoice: OpenInvoice;
  daysOverdue: number;
  reason: ChaseReason;
  score: number;
}

/**
 * Today's chase list, most important first. A pending client payment report
 * comes first (it's a 10-second check that may close the invoice). Then
 * invoices past the MSME 45-day limit, then overdue ones weighted by amount
 * and age. Invoices reminded in the last 3 days are left alone; paused ones
 * still appear (the reminder is paused, the money is still owed) unless
 * there's nothing else.
 */
export function chaseToday(invoices: OpenInvoice[], today: string, limit = 8): ChaseItem[] {
  const items: ChaseItem[] = [];
  for (const inv of invoices) {
    if (inv.outstanding <= 0) continue;
    const daysOverdue = daysBetween(inv.dueDate, today);
    if (inv.pendingClaim) {
      items.push({ invoice: inv, daysOverdue, score: 1e12, reason: { kind: "claim", label: "Client says they've paid — check your bank" } });
      continue;
    }
    if (daysOverdue < 0) continue;
    const recentlyReminded =
      inv.lastReminderAt !== null && daysBetween(inv.lastReminderAt.slice(0, 10), today) < 3;
    if (recentlyReminded && daysOverdue > 0) continue;
    const msmeBreached = inv.msmeDueDate !== null && inv.msmeDueDate < today;
    const weight = Math.log10(Math.max(10, inv.outstanding)) * (1 + Math.min(daysOverdue, 120) / 15);
    const reason: ChaseReason = msmeBreached
      ? { kind: "msme", label: `Past the MSME 45-day limit (${daysBetween(inv.msmeDueDate!, today)} days) — interest is due` }
      : daysOverdue === 0
        ? { kind: "due_today", label: "Due today" }
        : { kind: "overdue", label: `${daysOverdue} day${daysOverdue === 1 ? "" : "s"} overdue` };
    const paused = inv.remindersPaused || inv.clientRemindersPaused;
    items.push({ invoice: inv, daysOverdue, reason, score: (msmeBreached ? 1e9 : 0) + weight * (paused ? 0.25 : 1) });
  }
  return items.sort((a, b) => b.score - a.score).slice(0, limit);
}
