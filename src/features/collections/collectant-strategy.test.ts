import { it } from "node:test";
import assert from "node:assert/strict";
import { recommendStrategy, strategyQuestions } from "./collectant-strategy";
import { planActionChain } from "./collectant-action-chain";
import { composeDraft } from "./collectant-draft";
import { enrollCollectant, transitionCollectant, type CollectantCase, type WorkflowCommand } from "./collectant-workflow";

const today = "2026-12-18";
const start = enrollCollectant([], "demo", { payer: "Demo", reference: "INV", cashDueMinor: 3500000, currency: "INR",
  dueDate: "2026-12-01", blocker: "unknown", payerEvidence: "Agreement",
  initialContact: { status: "authorized", reference: "Permission" } }, "2026-12-01");
type Input = WorkflowCommand extends infer C ? C extends WorkflowCommand ? Omit<C, "expectedRevision" | "reference"> : never : never;
function step(c: CollectantCase, on: string, cmd: Input) {
  return transitionCollectant(c, { ...cmd, reference: "example-" + c.revision, expectedRevision: c.revision }, on);
}
const delivery = { type: "email_outcome", status: "delivered", route: "demo", copyVersion: 1, sourceVersion: 1,
  proposalKey: "a".repeat(64), contentHash: "b".repeat(64), occurredAt: "2026-12-01T10:00:00Z" } as const;
const sent = step(start, "2026-12-01", delivery);
const twice = step(sent, "2026-12-05", { ...delivery, occurredAt: "2026-12-05T10:00:00Z" });
const answered = step(twice, "2026-12-10", { type: "blocker", blocker: "unknown", replyTo: 2 });
const promise = step(start, "2026-12-01", { type: "promise", amountMinor: 1000000, date: "2026-12-03" });
const moved = step(promise, "2026-12-05", { type: "promise", amountMinor: 1000000, date: "2026-12-10" });

it("prioritises two current unanswered deliveries over old replies and reacts to a late reply on the first thread", () => {
  const before = recommendStrategy(twice, [answered], today)!;
  assert.equal(before.facts.recentUnanswered, 2);
  assert.equal(before.question, null);
  assert.equal(before.branch?.step, "contact");
  const plan = planActionChain(twice, today, before.branch);
  assert.equal(plan.branches[0]!.step, "contact");
  assert.ok(plan.branches.some(b => b.step === "refusal"));
  assert.equal(plan.executionAuthorized, false);
  const after = recommendStrategy(answered, [twice], today)!;
  assert.equal(after.facts.recentUnanswered, 0);
  assert.equal(after.facts.lastReply, 4);
  assert.equal(after.question, strategyQuestions.thread);
  assert.equal(answered.policy.attempts, 2);
  const partial = step(twice, "2026-12-09", { type: "receipt", currency: "INR", amountMinor: 500 });
  assert.equal(recommendStrategy(partial, [], today)!.facts.recentUnanswered, 0);
});

it("counts imported reminders separately and checks for later reviewed updates", () => {
  const entries = ["2026-12-03", "2026-12-06"].map(on => ({ kind: "reminder" as const, quote: "Me: Reminder", on }));
  const imported = step(start, today, { type: "history", entries });
  const advice = recommendStrategy(imported, [], today)!;
  assert.equal(advice.facts.delivered, 0);
  assert.equal(advice.facts.importedReminders, 2);
  assert.equal(advice.branch?.step, "contact");
  const updated = step(imported, today, { type: "history", entries: [{ kind: "approval_pending", on: "2026-12-09", quote: "Payer: Awaiting approval" }] });
  const current = recommendStrategy(updated, [], today)!;
  assert.equal(current.branch, null);
  assert.match(current.title, /approv/);
});

it("keeps the promised amount and date in the optional owner question without altering the original draft", () => {
  assert.equal(recommendStrategy(promise, [], today)!.question, null);
  const advice = recommendStrategy(moved, [], today)!;
  assert.equal(advice.question, strategyQuestions.owner);
  const original = composeDraft(moved, today, "org")!;
  const alternative = composeDraft(moved, today, "org", advice.question!)!;
  assert.ok(alternative.body.includes(advice.question!));
  assert.match(alternative.body, /10,000\.00 on 2026-12-10/);
  assert.doesNotMatch(alternative.body, /2026-12-03/);
  assert.notEqual(original.key, alternative.key);
  assert.deepEqual(composeDraft(moved, today, "org"), original);
});

it("keeps restricted and waiting cases free of suggested outreach and extra branches", () => {
  const held = [
    step(start, today, { type: "pause", paused: true }),
    step(start, today, { type: "dispute", open: true }),
    step(start, today, { type: "claim", status: "reported" }),
    step(start, today, { type: "contact", status: "objected" }),
    step(start, today, { type: "refer", owner: "Operator", reviewOn: today }),
    step(start, today, { type: "promise", amountMinor: 100, date: today }),
    step(start, today, { type: "refusal", amountMinor: 100 }),
    step(start, today, delivery),
  ];
  for (const c of held) {
    const advice = recommendStrategy(c, [moved], today)!;
    assert.equal(advice.question, null);
    assert.equal(advice.branch, null);
    assert.deepEqual(planActionChain(c, today, recommendStrategy(twice, [], today)!.branch), planActionChain(c, today));
    assert.equal(composeDraft(c, today, "org"), null);
  }
});
it("distinguishes full, partial and unreconciled refusals without changing the balance", () => {
  const full = step(start, today, { type: "refusal", amountMinor: start.intake.cashDueMinor });
  const partial = step(start, today, { type: "refusal", amountMinor: 100 });
  const receipt = step(full, today, { type: "receipt", amountMinor: 500, currency: "INR" });
  assert.match(recommendStrategy(full, [], today)!.title, /full refusal/);
  assert.match(recommendStrategy(partial, [], today)!.title, /Separate/);
  assert.match(recommendStrategy(receipt, [], today)!.title, /Reconcile/);
  assert.equal(planActionChain(receipt, today).remainingMinor, 3499500);
});
