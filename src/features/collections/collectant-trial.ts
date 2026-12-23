import "server-only";

import { randomInt } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { z } from "zod";
import { istDateOf } from "@/features/compliance/msme/claim";
import { COLLECTANT_CURRENCIES } from "./collectant-workflow";
import { measurePilotOutcome, OUTCOME_WINDOWS, type PilotBaseline, type PilotOutcome } from "./pilot-outcomes";
import { summarizePilotCohort } from "./pilot-cohort";

// Isolated feasibility rehearsal. No production database, send or scheduling capability.
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const currency = z.enum(COLLECTANT_CURRENCIES);
const instant = z.string().datetime();
const money = z.number().nonnegative().max(1e9).refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 0.0001);
const invoice = z.object({
  id, currency, status: z.enum(["sent", "viewed", "overdue", "partially_paid", "paid", "cancelled"]),
  total_amount: money, credited_amount: money, payment_amount: money, tds_deducted_amount: money,
  tds_applicable: z.boolean(), tds_expected_amount: money,
}).strict();
const ledger = z.array(z.object({
  id, invoice_id: id, amount: money, tds_amount: money, currency, paid_at: instant, created_at: instant,
}).strict()).max(1000);
const snapshot = z.object({ invoice, ledger }).strict();
const candidate = snapshot.extend({
  payer: id, due: z.string().date(), consentRef: id, consentedAt: instant,
  allocationAgreed: z.literal(true), beforeIntervention: z.literal(true),
}).strict();
const arms = ["supervised", "usual"] as const;
type Arm = typeof arms[number];
type Assigned = {
  payer: string; baseline: PilotBaseline; balance: number; band: string;
  arm: Arm; block: number;
};
const effort = z.object({
  freelancerMinutes: z.number().int().min(0).max(43200).nullable(),
  operatorMinutes: z.number().int().min(0).max(43200).nullable(),
  contacts: z.number().int().min(0).max(10000).nullable(),
  incident: z.boolean().nullable(),
}).strict();
const observation = z.object({
  invoiceId: id, evidence: snapshot.nullable(), missing: z.enum(["withdrawn", "unavailable", "deleted"]).nullable(),
  day30: effort.nullable(),
}).strict().refine(r => !!r.evidence !== !!r.missing && (!r.missing || !r.day30));

export async function prepareTrialRegistry(db: PGlite) {
  await db.exec(`create table if not exists collectant_trials (
    workspace text not null, trial text not null, started text not null, expected integer not null,
    primary key(workspace,trial)
  );
  create table if not exists collectant_assignments (
    workspace text not null, trial text not null, invoice_id text not null,
    allocation jsonb not null, consent_ref text not null,
    primary key(workspace,invoice_id),
    foreign key(workspace,trial) references collectant_trials
  );`);
}

// Freeze a single prospective batch. No result is revealed until every assignment commits.
export async function startTrial(db: PGlite, workspace: string, trial: string, started: string,
  raw: unknown, draw: () => number = () => randomInt(2)) {
  id.parse(workspace); id.parse(trial); instant.parse(started);
  const rows = z.array(candidate).min(2).max(30).parse(raw);
  const enrolled = Date.parse(started);
  const today = Date.parse(istDateOf(started));
  const payers = new Map<string, Assigned[]>();
  const consent = new Map<string, string>();
  for (const r of rows) {
    const v = r.invoice;
    const age = (today - Date.parse(r.due)) / 86400000;
    if (age < 1 || Date.parse(r.consentedAt) > enrolled || ["paid", "cancelled"].includes(v.status) ||
      consent.has(v.id) || r.ledger.some(p => Date.parse(p.created_at) > enrolled || Date.parse(p.paid_at) > enrolled))
      throw new Error("Ineligible enrollment or duplicate invoice");
    const baseline: PilotBaseline = {
      organization_id: workspace, invoice_id: v.id, enrolled_at: started, enrolled_by: null, currency: v.currency,
      total_amount: v.total_amount, credited_amount: v.credited_amount, tds_applicable: v.tds_applicable,
      tds_expected_amount: v.tds_expected_amount, cash_received: v.payment_amount,
      tds_recorded: v.tds_deducted_amount, prior_payment_ids: r.ledger.map(p => p.id),
    };
    const frozen = measurePilotOutcome(baseline, v, r.ledger, started);
    if (frozen.status !== "measured" || frozen.initialCash <= 0) throw new Error("Reconcile the enrollment ledger");
    const group = payers.get(r.payer) ?? [];
    group.push({ payer: r.payer, baseline, balance: frozen.initialCash, band: age <= 30 ? "1-30" : age <= 60 ? "31-60" : "61+",
      arm: "usual", block: -1 });
    payers.set(r.payer, group);
    consent.set(v.id, r.consentRef);
  }
  if (payers.size < 2) throw new Error("At least two payer relationships are required");
  const strata = new Map<string, Assigned[][]>();
  for (const group of payers.values()) {
    // Match on the complete set of currency/age bands. Never add different currencies.
    const profile = [...new Set(group.map(r => r.baseline.currency + "/" + r.band))].sort().join(",");
    const bucket = strata.get(profile) ?? [];
    bucket.push(group);
    strata.set(profile, bucket);
  }
  function compare(a: Assigned[], b: Assigned[]) {
    for (const code of COLLECTANT_CURRENCIES) {
      const total = (g: Assigned[]) => g.reduce((n,r) => n + (r.baseline.currency === code ? Math.round(r.balance * 100) : 0), 0);
      const difference = total(a) - total(b);
      if (difference) return difference;
    }
    return a[0]!.payer.localeCompare(b[0]!.payer);
  }
  let block = 0;
  for (const key of [...strata.keys()].sort()) {
    const groups = strata.get(key)!.sort(compare);
    for (let i = 0; i < groups.length; i += 2) {
      const flip = z.union([z.literal(0), z.literal(1)]).parse(draw());
      for (const [j, group] of groups.slice(i, i + 2).entries()) {
        for (const row of group) { row.arm = arms[(j + flip) % 2]!; row.block = block; }
      }
      block++;
    }
  }
  const assigned = [...payers.values()].flat();
  await db.transaction(async tx => {
    await tx.query("insert into collectant_trials values ($1,$2,$3,$4)", [workspace, trial, started, assigned.length]);
    for (const r of assigned) await tx.query("insert into collectant_assignments values ($1,$2,$3,$4::jsonb,$5)",
      [workspace, trial, r.baseline.invoice_id, JSON.stringify(r), consent.get(r.baseline.invoice_id)]);
  });
  return assigned.map(r => ({ invoiceId: r.baseline.invoice_id, arm: r.arm }));
}

type Unit = { block: number; arm: Arm; initial: number; cash: number };
// Exact two-sided randomisation test of no effect. Flip entire paired blocks
// (or singleton draws), keeping every invoice for the payer together.
function randomisation(units: Unit[]) {
  const blocks = [...new Set(units.map(u => u.block))];
  if (blocks.length > 15) return null;
  const indexed = units.map(u => ({ ...u, bit: 1 << blocks.indexOf(u.block) }));
  const gap = (mask: number) => {
    let a = 0, b = 0, x = 0, y = 0;
    for (const u of indexed) {
      if ((u.arm === "supervised") !== !!(mask & u.bit)) { a += u.initial; x += u.cash; }
      else { b += u.initial; y += u.cash; }
    }
    return a && b ? x / a - y / b : null;
  };
  const observed = gap(0);
  if (observed === null) return null;
  let valid = 0, extreme = 0;
  for (let mask = 0; mask < 2 ** blocks.length; mask++) {
    const delta = gap(mask);
    if (delta === null) continue;
    valid++;
    if (Math.abs(delta) + 1e-12 >= Math.abs(observed)) extreme++;
  }
  return { allocations: valid, twoSidedP: extreme / valid };
}

export async function reportTrial(db: PGlite, workspace: string, trial: string, asOf: string, raw: unknown) {
  id.parse(workspace); id.parse(trial); instant.parse(asOf);
  const { rows } = await db.query<{ allocation: Assigned; expected: number }>(
    "select allocation,expected from collectant_assignments join collectant_trials using(workspace,trial) where workspace=$1 and trial=$2 order by invoice_id", [workspace, trial]);
  const members = rows.map(r => r.allocation);
  if (!members.length || rows[0]?.expected !== members.length) throw new Error("Trial unavailable");
  const started = members[0]!.baseline.enrolled_at;
  const elapsed = (Date.parse(asOf) - Date.parse(started)) / 86400000;
  if (elapsed < 0) throw new Error("Observation precedes enrollment");
  const updates = z.array(observation).max(30).parse(raw);
  const inputs = new Map(updates.map(r => [r.invoiceId, r]));
  if (inputs.size !== updates.length || updates.some(r => !members.some(m => m.baseline.invoice_id === r.invoiceId) ||
    (r.day30 && elapsed < 30))) throw new Error("Invalid trial observations");
  const outcomes = new Map<string, PilotOutcome>();
  for (const { baseline } of members) {
    const e = inputs.get(baseline.invoice_id)?.evidence;
    if (e) outcomes.set(baseline.invoice_id, measurePilotOutcome(baseline, e.invoice, e.ledger, asOf));
  }
  const byArm = arms.map(arm => {
    const group = members.filter(m => m.arm === arm);
    return summarizePilotCohort(group.map(m => ({
      id: m.baseline.invoice_id, invoice_id: m.baseline.invoice_id, enrolled_at: started,
      organization_id: workspace, currency: m.baseline.currency, initial_cash: m.balance,
    })), outcomes, workspace, asOf);
  });
  return COLLECTANT_CURRENCIES.flatMap(currency => {
    const group = members.filter(m => m.baseline.currency === currency);
    if (!group.length) return [];
    const summarize = (arm: Arm, i: number) => {
      const assigned = group.filter(m => m.arm === arm);
      const missing = { withdrawn: 0, deleted: 0, unavailable: 0, unreported: 0, cancelled: 0, inconsistent_ledger: 0, no_baseline: 0 };
      for (const { baseline } of assigned) {
        const input = inputs.get(baseline.invoice_id);
        const outcome = outcomes.get(baseline.invoice_id);
        if (!input) missing.unreported++;
        else if (input.missing) missing[input.missing]++;
        else if (outcome?.status === "unavailable") missing[outcome.reason]++;
      }
      const reports = assigned.flatMap(m => inputs.get(m.baseline.invoice_id)?.day30 ?? []);
      const field = (key: "freelancerMinutes" | "operatorMinutes" | "contacts") => {
        const values = reports.flatMap(r => r[key] ?? []);
        return { reported: values.length, mean: values.length ? values.reduce((a,b) => a+b, 0) / values.length : null };
      };
      return { arm, missing, cases: assigned.length, payers: new Set(assigned.map(m => m.payer)).size,
        windows: byArm[i]!.find(r => r.currency === currency)?.windows ?? [],
        freelancer: field("freelancerMinutes"), operator: field("operatorMinutes"), contacts: field("contacts"),
        safetyReported: reports.filter(r => r.incident !== null).length, incidents: reports.filter(r => r.incident).length };
    };
    const a = summarize("supervised", 0), b = summarize("usual", 1);
    const windows = OUTCOME_WINDOWS.map(days => {
      const x = a.windows.find(w => w.days === days)?.observedShare;
      const y = b.windows.find(w => w.days === days)?.observedShare;
      const gapPoints = x == null || y == null ? null : 100 * (x-y);
      const test = days === 30 && gapPoints !== null ? randomisation(group.map(m => {
        const outcome = outcomes.get(m.baseline.invoice_id);
        if (outcome?.status !== "measured") throw new Error("Missing outcome");
        return { arm: m.arm, block: m.block, initial: Math.round(m.balance * 100),
          cash: Math.round(outcome.windows.find(w => w.days === days)!.cash! * 100) };
      })) : null;
      return { days, gapPoints, test };
    });
    const freelancerMinutesDifference = a.freelancer.reported === a.cases && b.freelancer.reported === b.cases &&
      a.freelancer.mean !== null && b.freelancer.mean !== null ? b.freelancer.mean - a.freelancer.mean : null;
    return [{ currency, supervised: a, usual: b, windows, freelancerMinutesDifference }];
  });
}
