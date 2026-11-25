import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeSchedule, milestoneLineDescription, SCHEDULE_PRESETS, validateSchedule, type ScheduleRowInput } from "./schedule";

const r = (label: string, kind: ScheduleRowInput["kind"], value: number | null, onAcceptance = false): ScheduleRowInput => ({ label, kind, value, onAcceptance });

describe("payment schedule", () => {
  it("computes %, fixed and balance; balance absorbs rounding", () => {
    const v = validateSchedule([r("Deposit", "percent", 33.33, true), r("Draft", "fixed", 10000), r("Final", "balance", null)], 100000);
    assert.ok(v.ok);
    if (!v.ok) return;
    const c = computeSchedule(v.rows, 100000);
    assert.deepEqual(c.map((x) => x.amount), [33330, 10000, 56670]);
    assert.equal(c.reduce((s, x) => s + x.amount, 0), 100000);
    assert.equal(c[2]!.share, 56.67);
  });

  it("every preset is valid", () => {
    for (const p of SCHEDULE_PRESETS) assert.ok(validateSchedule(p.rows, 99999).ok, p.key);
  });

  it("rejects bad schedules", () => {
    const bad = (rows: ScheduleRowInput[], sub = 50000) => {
      const v = validateSchedule(rows, sub);
      return v.ok ? "ok" : v.error;
    };
    assert.equal(validateSchedule([], 0).ok, true, "no schedule is fine");
    assert.match(bad([r("Balance", "balance", null)]), /at least two/);
    assert.match(bad([r("A", "percent", 50), r("B", "percent", 50)]), /balance/);
    assert.match(bad([r("Bal", "balance", null), r("A", "percent", 50)]), /last payment/);
    assert.match(bad([r("A", "percent", 50), r("B", "percent", 10, true), r("C", "balance", null)]), /first payment/);
    assert.match(bad([r("A", "percent", 0), r("C", "balance", null)]), /percentage/);
    assert.match(bad([r("A", "fixed", 50000), r("C", "balance", null)]), /whole proposal/);
    assert.match(bad([r("  ", "percent", 20), r("C", "balance", null)]), /Name payment 1/);
    assert.match(bad([r("A", "percent", 20), r("C", "balance", null)], 0), /line items/);
    assert.match(bad([r("A", "percent", 20), r("C", "balance", null, true)]), /first payment|balance can't/);
  });

  it("describes the invoice line", () => {
    assert.equal(
      milestoneLineDescription({ proposalTitle: "Website", label: "Deposit", position: 0, count: 3, share: 30 }),
      "Website — Deposit (payment 1 of 3, 30%)",
    );
  });
});
