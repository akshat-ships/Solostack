import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { prepareTrialRegistry, reportTrial, startTrial } from "./collectant-trial";

const db = new PGlite();
before(async () => { await prepareTrialRegistry(db); });
after(async () => { await db.close(); });
const date = (n: number) => new Date(Date.UTC(2026, 2, 1+n)).toISOString();
const row = (id: string, payer = id, currency = "INR", amount = 100) => ({
  invoice: { id, currency, total_amount: amount, credited_amount: 0, payment_amount: 0,
    status: "overdue", tds_applicable: false, tds_expected_amount: 0, tds_deducted_amount: 0 },
  payer, due: "2026-02-14", consentRef: "consent", consentedAt: date(-1), allocationAgreed: true,
  beforeIntervention: true, ledger: [],
});
function observed(r: ReturnType<typeof row>, amount: number, days = 15, minutes: number | null = null) {
  const invoiceId = r.invoice.id;
  return { invoiceId, missing: null, day30: minutes === null ? null :
    { freelancerMinutes: minutes, operatorMinutes: 4, contacts: 2, incident: false },
    evidence: { invoice: { ...r.invoice, payment_amount: amount },
      ledger: amount ? [{ invoice_id: invoiceId, id: "payment-" + invoiceId, currency: r.invoice.currency,
        amount, tds_amount: 0, paid_at: date(days), created_at: date(days) }] : [] } };
}
it("freezes assignment before outcomes and never splits a payer across currencies or overdue bands", async () => {
  const inputs = [row("a","x"), row("b","y"), { ...row("c","x","USD"), due: "2025-10-01" },
    { ...row("d","y","USD"), due: "2025-11-01" }];
  const assignments = await startTrial(db, "one", "test", date(0), inputs, () => 0);
  const arm = (id: string) => assignments.find(a => a.invoiceId === id)!.arm;
  assert.equal(arm("a"), arm("c"));
  assert.notEqual(arm("a"), arm("b"));
  await assert.rejects(startTrial(db, "one", "test", date(0), inputs, () => 1));
  await assert.rejects(startTrial(db, "one", "other", date(0), [row("new"), row("a")]));
  await assert.rejects(reportTrial(db, "one", "other", date(31), []));
  await assert.rejects(reportTrial(db, "two", "test", date(31), []));
  const reports = await reportTrial(db, "one", "test", date(30), inputs.map(r => observed(r, 50)));
  assert.deepEqual(reports.map(r => r.currency), ["INR", "USD"]);
  assert.ok(reports.every(r => r.windows[1]!.gapPoints === 0));
  assert.doesNotMatch(JSON.stringify(reports), /consent|invoice_id|payment-/);
});
it("compares cash-weighted ledger observations, supports zero minutes and tests whole-payer flips", async () => {
  const inputs = [row("a","a","INR",200),row("b"),row("c"),row("d")];
  const assigned = await startTrial(db, "two", "pairs", date(0), inputs, () => 0);
  const updates = inputs.map(r => {
    const supervised = assigned.find(a => a.invoiceId === r.invoice.id)!.arm === "supervised";
    return observed(r, supervised ? r.invoice.total_amount : 0, 30, supervised ? 0 : 15);
  });
  const [report] = await reportTrial(db, "two", "pairs", date(30), updates);
  assert.deepEqual(report!.windows.map(w => w.gapPoints), [0,100,null]);
  assert.deepEqual(report!.windows[1]!.test, { allocations: 4, twoSidedP: 0.5 });
  assert.equal(report!.freelancerMinutesDifference, 15);
  assert.equal(report!.supervised.payers, 2);
  assert.equal(report!.usual.cases, 2);
  await assert.rejects(reportTrial(db, "two", "pairs", date(29), updates));
  await assert.rejects(reportTrial(db, "two", "pairs", date(30), [...updates, updates[0]]));
});
it("keeps missing outcomes and withdrawals in the denominator and suppresses incomplete comparisons", async () => {
  const a = row("a"), b = row("b"), c = row("c"), d = row("d");
  await startTrial(db, "three", "missing", date(0), [a,b,c,d], () => 0);
  const bad = observed(c, 75);
  bad.evidence.ledger = [];
  const [report] = await reportTrial(db, "three", "missing", date(61), [
    observed(a, 50), { invoiceId: "b", missing: "withdrawn", evidence: null, day30: null }, bad,
  ]);
  assert.equal(report!.supervised.windows[1]!.initialCash, 200);
  assert.equal(report!.supervised.windows[1]!.observedCash, 50);
  assert.equal(report!.usual.windows[1]!.unavailableInitialCash, 200);
  assert.equal(report!.usual.missing.withdrawn, 1);
  assert.equal(report!.usual.missing.unreported, 1);
  assert.equal(report!.supervised.missing.inconsistent_ledger, 1);
  assert.ok(report!.windows.every(w => w.gapPoints === null && w.test === null));
  assert.equal(report!.freelancerMinutesDifference, null);
});
it("rejects retrospective assignment, incomplete baselines and missing consent", async () => {
  const a = row("a");
  for (const patch of [{ allocationAgreed: false }, { consentedAt: date(1) }, { beforeIntervention: false },
    { invoice: { ...a.invoice, payment_amount: 1 } }, { due: "2026-03-01" }, { arm: "usual" }]) {
    await assert.rejects(startTrial(db, "four", "invalid", date(0), [{ ...a, ...patch }, row("b")]));
  }
});

it("keeps net collectible cash fixed, excludes prior and TDS-only payments and catches a lost assignment", async () => {
  const initial = row("prior");
  const before = { id: "old", invoice_id: "prior", amount: 20, tds_amount: 2, currency: "INR", paid_at: date(-2), created_at: date(-2) };
  const original = { ...initial, invoice: { ...initial.invoice, status: "partially_paid", payment_amount: 20,
    tds_applicable: true, tds_expected_amount: 10, tds_deducted_amount: 2 }, ledger: [before] };
  await startTrial(db, "five", "net", date(0), [original, row("second")], () => 0);
  const update = { invoiceId: "prior", missing: null, day30: null,
    evidence: { invoice: { ...original.invoice, tds_deducted_amount: 10 },
      ledger: [before, { ...before, id: "tds", amount: 0, tds_amount: 8, paid_at: date(4), created_at: date(4) }] } };
  const [report] = await reportTrial(db, "five", "net", date(30), [update, observed(row("second"), 0)]);
  assert.equal(report!.supervised.windows[1]!.initialCash, 70);
  assert.equal(report!.supervised.windows[1]!.observedCash, 0);
  assert.equal(report!.windows[1]!.gapPoints, 0);
  await db.exec("delete from collectant_assignments where workspace='five' and invoice_id='second'");
  await assert.rejects(reportTrial(db, "five", "net", date(30), [update]), /unavailable/);
});
