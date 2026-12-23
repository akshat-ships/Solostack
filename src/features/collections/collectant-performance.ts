import "server-only";

import type { CaseTarget } from "./collectant-dashboard";
import { z } from "zod";
import { COLLECTANT_CURRENCIES } from "./collectant-workflow";
import { assertCollectantOperator, type CollectantScope } from "./collectant-journal";
import type { ReviewRpc } from "./collectant-postgres";

const day = z.string().date();
const count = z.number().int().nonnegative().safe();
const effortFields = z.object({
  freelancer: count.max(21600).nullable(), operator: count.max(21600).nullable(), manual: count.max(10000).nullable(),
}).strict();
const effortRecord = effortFields.extend({ start: day, end: day, version: count });
export type EffortRecord = z.infer<typeof effortRecord>;
export type EffortInput = z.infer<typeof effortFields>;

export async function caseEffort(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget, today: string, input?: unknown) {
  assertCollectantOperator(scope);
  if (scope.organizationId !== target.organizationId || scope.actorId !== target.actorId || today !== target.day)
    throw new Error("Session changed");
  const context = { org: scope.organizationId, actor: scope.actorId, id: target.caseId, expected: target.revision, day: today };
  if (input !== undefined) {
    const record = effortFields.extend({ version: count }).strict().parse(input);
    if (await rpc({ op: "record_effort", ...context, ...record }) !== true) throw new Error("Effort report changed");
  }
  return effortRecord.parse(await rpc({ op: "effort", ...context }));
}

const wording = z.enum(["standard", "owner", "cutoff", "brief", "thread", "edited"]);
const row = z.object({
  currency: z.enum(COLLECTANT_CURRENCIES), initial: count.positive(), due: day, start: day, latest: day,
  complete: z.literal(true), closed: z.boolean(), steps: count, delivered: count, bounced: count, answered: count,
  receipts: z.array(z.object({ day, amount: count.positive(), revision: count.positive() }).strict()),
  first: z.object({ day, revision: count.positive(), wording, replied: z.boolean(), repeats: count, effort: effortFields.nullable() }).strict().nullable(),
}).strict();
type Row = z.infer<typeof row>;
const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86400000;
function sum(values: number[]) {
  const result = values.reduce((n, value) => n + value, 0);
  if (!Number.isSafeInteger(result)) throw new Error("Performance total exceeds safe precision");
  return result;
}
function median(values: number[]) {
  if (!values.length) return null;
  values.sort((a,b) => a-b);
  const mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2;
}

function summarize(currency: Row["currency"], rows: Row[], today: string) {
  const initial = sum(rows.map(r => r.initial));
  const firstDays: number[] = [], finalDelay: number[] = [];
  let received = 0, closedBalance = 0, openOverdue = 0;
  for (const r of rows) {
    const amount = sum(r.receipts.map(p => p.amount));
    if (amount > r.initial || r.start > r.latest || r.latest > today || r.answered > r.delivered ||
      !!r.delivered !== !!r.first || (r.first && (r.first.day < r.start || r.first.day > r.latest || r.first.repeats >= r.delivered ||
        (r.first.effort && days(r.first.day, today) <= 14))) ||
      r.receipts.some((p, i) => p.day < r.start || p.day > r.latest ||
        (i > 0 && (p.revision <= r.receipts[i-1]!.revision || p.day < r.receipts[i-1]!.day))))
      throw new Error("Inconsistent case metrics");
    received += amount;
    if (r.closed) closedBalance += r.initial - amount;
    else if (r.due < today) openOverdue += r.initial - amount;
    if (r.receipts.length) firstDays.push(days(r.start, r.receipts[0]!.day));
    if (amount === r.initial) finalDelay.push(Math.max(0, days(r.due, r.receipts.at(-1)!.day)));
  }
  // Include day zero and the entire cutoff date. Today is still in progress.
  const milestones = [14, 30, 60].map(window => {
    const mature = rows.filter(r => days(r.start, today) > window);
    return { window, cases: mature.length, initial: sum(mature.map(r => r.initial)),
      received: sum(mature.flatMap(r => r.receipts.filter(p => days(r.start, p.day) <= window).map(p => p.amount))) };
  });
  const strategies = wording.options.flatMap(key => {
    const group = rows.filter(r => r.first?.wording === key);
    if (!group.length) return [];
    const mature = group.filter(r => days(r.first!.day, today) > 14);
    const outcomes = mature.map(r => {
      const first = r.first!;
      // Revision order distinguishes payments on either side of a same-day delivery.
      const before = r.receipts.filter(p => p.revision < first.revision);
      const after = r.receipts.filter(p => p.revision > first.revision && days(first.day, p.day) <= 14);
      const balance = r.initial - sum(before.map(p => p.amount));
      if (balance <= 0 || r.receipts.some(p => p.revision === first.revision ||
          (p.revision < first.revision ? p.day > first.day : p.day < first.day)))
        throw new Error("Inconsistent delivery history");
      return { balance, received: sum(after.map(p => p.amount)), first };
    });
    function effort(field: keyof EffortInput) {
      const values = outcomes.flatMap(o => o.first.effort?.[field] ?? []);
      return { reported: values.length, median: median(values) };
    }
    return [{ key, total: group.length, cases: mature.length, replied: mature.filter(r => r.first!.replied).length,
      paid: outcomes.filter(o => o.received > 0).length, settled: outcomes.filter(o => o.received === o.balance).length,
      balance: sum(outcomes.map(o => o.balance)), received: sum(outcomes.map(o => o.received)),
      repeats: sum(outcomes.map(o => o.first.repeats)), freelancer: effort("freelancer"),
      operator: effort("operator"), manual: effort("manual") }];
  });
  return { currency, cases: rows.length, initial, received, open: initial - received - closedBalance, openOverdue, closedBalance,
    firstDays: median(firstDays), withReceipts: firstDays.length, fullyReceived: finalDelay.length, delay: median(finalDelay),
    steps: sum(rows.map(r => r.steps)), delivered: sum(rows.map(r => r.delivered)), bounced: sum(rows.map(r => r.bounced)),
    answered: sum(rows.map(r => r.answered)), milestones, strategies };
}

export function performanceReport(input: unknown, today: string) {
  day.parse(today);
  const rows = z.array(row).parse(input);
  return COLLECTANT_CURRENCIES.flatMap(currency => {
    const group = rows.filter(r => r.currency === currency);
    return group.length ? [summarize(currency, group, today)] : [];
  });
}
export type PerformanceReport = ReturnType<typeof performanceReport>;

export async function loadPerformance(rpc: ReviewRpc, scope: CollectantScope, today: string) {
  assertCollectantOperator(scope);
  return performanceReport(await rpc({ op: "performance", org: scope.organizationId, actor: scope.actorId }), today);
}
