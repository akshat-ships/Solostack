/**
 * Proposal payment schedules (Track 2.4). Pure.
 *
 * A schedule is an optional deposit (invoiced the moment the client
 * accepts), any number of milestones as a % of the proposal subtotal or a
 * fixed amount, and a final "balance" row that takes whatever is left. The
 * balance row means editing line items can't break the schedule; the only
 * rule is that the explicit rows must leave something for the balance.
 * Amounts are pre-GST — GST is added on each invoice.
 */

export const MAX_MILESTONES = 8;

export interface ScheduleRowInput {
  label: string;
  kind: "percent" | "fixed" | "balance";
  /** % (0–100, exclusive) or a fixed amount; ignored for balance. */
  value: number | null;
  onAcceptance: boolean;
}

export interface ScheduleRow extends ScheduleRowInput {
  position: number;
}

export interface ComputedRow extends ScheduleRow {
  amount: number;
  /** Share of the subtotal, for display. */
  share: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export type ScheduleValidation = { ok: true; rows: ScheduleRow[] } | { ok: false; error: string };

export function validateSchedule(input: ScheduleRowInput[], subtotal: number): ScheduleValidation {
  if (input.length === 0) return { ok: true, rows: [] };
  if (input.length < 2) return { ok: false, error: "A schedule needs at least two payments — e.g. a deposit and the balance." };
  if (input.length > MAX_MILESTONES) return { ok: false, error: `Up to ${MAX_MILESTONES} payments.` };
  if (!(subtotal > 0)) return { ok: false, error: "Add line items to the proposal before setting a payment schedule." };

  const rows: ScheduleRow[] = input.map((r, i) => ({ ...r, label: r.label.trim().slice(0, 120), position: i }));
  const balances = rows.filter((r) => r.kind === "balance");
  if (balances.length !== 1 || rows[rows.length - 1]!.kind !== "balance") {
    return { ok: false, error: "The last payment must be the balance (whatever is left)." };
  }
  for (const r of rows) {
    if (!r.label) return { ok: false, error: `Name payment ${r.position + 1}.` };
    if (r.onAcceptance && r.position !== 0) return { ok: false, error: "Only the first payment can be due on acceptance." };
    if (r.kind === "percent" && !(r.value !== null && r.value > 0 && r.value < 100)) {
      return { ok: false, error: `“${r.label}”: enter a percentage between 0 and 100.` };
    }
    if (r.kind === "fixed" && !(r.value !== null && r.value > 0)) {
      return { ok: false, error: `“${r.label}”: enter an amount.` };
    }
    if (r.kind === "percent") r.value = round2(r.value!);
    if (r.kind === "fixed") r.value = round2(r.value!);
    if (r.kind === "balance") {
      r.value = null;
      if (r.onAcceptance) return { ok: false, error: "The balance can't be due on acceptance." };
    }
  }
  const computed = computeSchedule(rows, subtotal);
  const balance = computed[computed.length - 1]!;
  if (balance.amount < 1) {
    return { ok: false, error: "These payments already add up to the whole proposal — leave something for the balance, or remove one." };
  }
  return { ok: true, rows };
}

/** Concrete amounts against a subtotal. The balance absorbs rounding. */
export function computeSchedule(rows: ScheduleRow[], subtotal: number): ComputedRow[] {
  let used = 0;
  const out: ComputedRow[] = rows.map((r) => {
    if (r.kind === "balance") return { ...r, amount: 0, share: 0 };
    const amount = r.kind === "percent" ? round2((subtotal * (r.value ?? 0)) / 100) : round2(r.value ?? 0);
    used = round2(used + amount);
    return { ...r, amount, share: subtotal > 0 ? round2((amount / subtotal) * 100) : 0 };
  });
  const bal = out.find((r) => r.kind === "balance");
  if (bal) {
    bal.amount = round2(subtotal - used);
    bal.share = subtotal > 0 ? round2((bal.amount / subtotal) * 100) : 0;
  }
  return out;
}

export const SCHEDULE_PRESETS: Array<{ key: string; label: string; rows: ScheduleRowInput[] }> = [
  {
    key: "50-50",
    label: "50% upfront, 50% on delivery",
    rows: [
      { label: "Deposit", kind: "percent", value: 50, onAcceptance: true },
      { label: "On delivery", kind: "balance", value: null, onAcceptance: false },
    ],
  },
  {
    key: "30-40-30",
    label: "30 / 40 / 30",
    rows: [
      { label: "Deposit", kind: "percent", value: 30, onAcceptance: true },
      { label: "First draft", kind: "percent", value: 40, onAcceptance: false },
      { label: "Final delivery", kind: "balance", value: null, onAcceptance: false },
    ],
  },
  {
    key: "monthly-3",
    label: "Three equal parts",
    rows: [
      { label: "Month 1", kind: "percent", value: 33.33, onAcceptance: true },
      { label: "Month 2", kind: "percent", value: 33.33, onAcceptance: false },
      { label: "Month 3", kind: "balance", value: null, onAcceptance: false },
    ],
  },
];

/** Invoice line for a milestone, e.g. "Website redesign — Deposit (30%)". */
export function milestoneLineDescription(args: {
  proposalTitle: string;
  label: string;
  position: number;
  count: number;
  share: number;
}): string {
  const pct = Number.isInteger(args.share) ? `${args.share}%` : `${args.share.toFixed(2)}%`;
  return `${args.proposalTitle} — ${args.label} (payment ${args.position + 1} of ${args.count}, ${pct})`.slice(0, 500);
}
