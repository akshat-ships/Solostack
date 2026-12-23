import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { performanceReport } from "./collectant-performance";

const base = { currency: "INR", initial: 10000, due: "2026-01-10", start: "2026-01-01", latest: "2026-02-01",
  closed: false, complete: true, steps: 3, delivered: 0, bounced: 0, answered: 0, first: null, receipts: [] };
const partial = { ...base, receipts: [{ day: "2026-01-15", amount: 3000, revision: 2 },
  { day: "2026-01-16", amount: 2000, revision: 3 }] };
const today = "2026-03-03";
describe("Collectant performance", () => {
  it("uses complete windows, partial cash and the starting balance of each cohort", () => {
    const [result] = performanceReport([partial, { ...base, closed: true }, { ...base, start: "2026-02-17", latest: today }], today);
    assert.deepEqual(result!.milestones.map(m => [m.cases,m.initial,m.received]), [[2,20000,3000],[2,20000,5000],[2,20000,5000]]);
    assert.equal(result!.openOverdue, 15000);
    assert.equal(result!.closedBalance, 10000);
    assert.equal(result!.received, 5000);
    assert.equal(result!.delay, null);
    assert.equal(result!.firstDays, 14);
  });
  it("keeps currencies separate and clamps early final receipts to zero days overdue", () => {
    const [inr, usd] = performanceReport([base, ...["2026-01-01","2026-01-19"].map(day => ({
      ...base, currency: "USD", receipts: [{ day, amount: 10000, revision: 2 }],
    }))], today);
    assert.equal(inr!.firstDays, null);
    assert.equal(usd!.firstDays, 9);
    assert.equal(usd!.delay, 4.5);
    assert.equal(usd!.fullyReceived, 2);
  });
  it("excludes receipts before delivery or outside day 14 and keeps immature groups visible", () => {
    const first = { day: "2026-01-02", revision: 3, wording: "cutoff", replied: false, repeats: 1, effort: null };
    const mail = { ...base, first, delivered: 2 };
    const [result] = performanceReport([
      { ...mail, receipts: [{ day: first.day, revision: 2, amount: 500 }] },
      { ...mail, receipts: [{ day: "2026-01-16", revision: 4, amount: 500 }] },
      { ...mail, receipts: [{ day: "2026-01-17", revision: 4, amount: 500 }] },
      { ...mail, first: { ...first, day: "2026-02-17" }, latest: today },
    ], today);
    const missing = { reported: 0, median: null };
    assert.deepEqual(result!.strategies, [{ key: "cutoff", total: 4, cases: 3, replied: 0, paid: 1,
      settled: 0, balance: 29500, received: 500, repeats: 3, freelancer: missing, operator: missing, manual: missing }]);
  });
  it("uses the balance at delivery and separates reported zero from missing effort", () => {
    const first = { day: "2026-01-02", revision: 3, wording: "owner", replied: false, repeats: 0 };
    const mail = { ...base, delivered: 1 };
    const [result] = performanceReport([
      { ...mail, first: { ...first, effort: { freelancer: 0, operator: 12, manual: 1 } },
        receipts: [{ day: first.day, revision: 2, amount: 2000 }, { day: first.day, revision: 4, amount: 8000 }] },
      { ...mail, first: { ...first, effort: { freelancer: 8, operator: null, manual: 0 } }, closed: true },
      { ...mail, first: { ...first, effort: null }, receipts: [{ day: "2026-01-16", revision: 5, amount: 1000 }] },
    ], today);
    const s = result!.strategies[0]!;
    assert.deepEqual([s.balance, s.received, s.settled, s.paid], [28000, 9000, 1, 2]);
    assert.deepEqual(s.freelancer, { median: 4, reported: 2 });
    assert.deepEqual(s.operator, { median: 12, reported: 1 });
    assert.deepEqual(s.manual, { median: 0.5, reported: 2 });
    assert.throws(() => performanceReport([{ ...mail, first: { ...first, effort: null },
      receipts: [{ day: first.day, amount: 10000, revision: 2 }] }], today));
  });
  it("refuses partial histories and impossible balances instead of reporting zero", () => {
    assert.deepEqual(performanceReport([], today), []);
    for (const patch of [{ complete: false }, { initial: 2000 }, { latest: "2026-03-04" }, { answered: 1 }])
      assert.throws(() => performanceReport([{ ...partial, ...patch }], today));
  });
});
