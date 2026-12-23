import { it } from "node:test";
import assert from "node:assert/strict";
import { breakEvenSeconds, simulateCollections } from "./collectant-simulation";

it("replays the supervised 60-day cohort and reconciles effort and cash against the original scenarios", async () => {
  const { rows, report, workload, timers } = await simulateCollections();
  assert.deepEqual(workload, { attempts: 18, weekly: 18, frequent: 19, evidenceAndContact: 0, includingIntake: 49, eventUpdates: 18, decisions: 18 });
  const original = await simulateCollections("separate");
  assert.deepEqual(original.rows, rows);
  assert.equal(original.report.steps, 80);
  const combined = await simulateCollections("combined");
  assert.deepEqual(combined.rows, rows);
  assert.equal(combined.report.steps, 62);
  assert.equal(combined.workload.includingIntake, 75);
  assert.equal(report.steps, 36);
  const delayed = await simulateCollections("weekly-repeat");
  assert.equal(delayed.workload.attempts, 17);
  assert.equal(delayed.report.steps, 35);
  assert.deepEqual(delayed.report.milestones.map(m => m.received), report.milestones.map(m => m.received));
  assert.deepEqual(delayed.rows.find(r => r.scenario === "Promise elapsed")?.attempts, [0, 6]);
  assert.equal(timers, 7);
  assert.equal(report.initial, 45500000);
  assert.equal(report.open, 22500000);
  assert.equal(report.closedBalance, 3500000);
  assert.deepEqual(report.milestones.map(m => m.received), [13500000, 17000000, 19500000]);
  assert.equal(report.fullyReceived, 5);
  assert.equal(report.bounced, 1);
  assert.equal(report.answered, 8);
  assert.equal(report.strategies.length, 1);
  const first = report.strategies[0]!;
  assert.deepEqual([first.key, first.cases, first.replied, first.paid, first.settled, first.repeats],
    ["standard", 11, 8, 4, 2, 6]);
  assert.deepEqual([first.balance, first.received], [38500000, 10000000]);
  assert.equal(delayed.report.strategies[0]!.repeats, 5);
  assert.equal(first.freelancer.median, null);
  assert.equal(first.operator.reported, 0);
  const outcome = (name: string) => rows.find(r => r.scenario === name)!.outcome;
  assert.match(outcome("Full refusal"), /referral acceptance/);
  assert.match(outcome("Partial refusal"), /payment refusal/);
  assert.match(outcome("Unverified transfer"), /reported payment/);
  assert.match(outcome("Contact objection"), /Stop contact/);
  assert.match(outcome("Contested work"), /unresolved/);
  assert.match(outcome("Invalid address"), /contact authority/);
  assert.match(outcome("Agency funding only"), /paused/);
});

it("keeps effort assumptions separate from measured actions", () => {
  assert.equal(breakEvenSeconds(18, 36, 30), 60);
  assert.equal(breakEvenSeconds(18, 80, 45), 200);
  assert.throws(() => breakEvenSeconds(0, 10, 30));
});
