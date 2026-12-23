import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { planActionChain } from "./collectant-action-chain";
import { collectantExamples, transitionCollectant, remainingCash, type CollectantCase, type WorkflowCommand } from "./collectant-workflow";
import { appendCollectantRequest, replayCollectantJournal } from "./collectant-journal";

const today = "2026-12-17";
type Input = WorkflowCommand extends infer C ? C extends WorkflowCommand ? Omit<C, "expectedRevision" | "reference"> : never : never;
const step = (c: CollectantCase, command: Input, on = today) => transitionCollectant(c, {
  ...command, expectedRevision: c.revision, reference: `sample-${c.revision}`,
}, on);
const start = collectantExamples(today)[0]!;
const ready = (c = start) => step(step(c, { type: "evidence", kind: "obligor" }), { type: "contact", status: "authorized" });
const choices = (c: CollectantCase, on = today) => planActionChain(c, on).branches.map(b => b.step);

describe("Conditional action chain", () => {
  it("adapts to payer evidence and the agency dependency without mutating the case", () => {
    const before = JSON.stringify(start);
    assert.equal(planActionChain(start, today).suggested, "obligor");
    assert.equal(planActionChain(step(start, { type: "evidence", kind: "obligor" }), today).suggested, "contact");
    assert.equal(choices(ready())[0], "blocker");
    assert.equal(choices(ready(collectantExamples(today)[2]!))[0], "upstream");
    assert.equal(JSON.stringify(start), before);
  });

  it("projects the review after actual completion without approving another action", () => {
    const approved = step(ready(), { type: "approve" });
    assert.equal(planActionChain(approved, today).approved, true);
    const done = step(approved, { type: "complete" });
    const plan = planActionChain(done, today);
    assert.equal(plan.task.reviewOn, "2026-12-20");
    assert.match(plan.branches[0]!.when, /2026-12-20/);
    assert.equal(plan.branches[0]!.step, null);
    assert.equal(plan.executionAuthorized, false);
    assert.equal(done.policy.attempts, 1);
    assert.ok(choices(done).includes("promise"));
    const due = planActionChain(done, plan.task.reviewOn!);
    assert.equal(due.task.kind, "proposal");
    assert.equal(due.approved, false);
    assert.ok(plan.branches[0]!.next.includes(due.task.title));
  });

  it("waits through the promised day, then routes a bounded follow-up to escalation", () => {
    const promised = step(ready(), { type: "promise", date: "2026-12-21", amountMinor: 2500 });
    const wait = planActionChain(promised, "2026-12-21");
    assert.equal(wait.task.reviewOn, "2026-12-22");
    assert.match(wait.branches[0]!.next, /missed commitment/);
    const on = wait.task.reviewOn!;
    const sent = step(step(promised, { type: "approve" }, on), { type: "complete" }, on);
    assert.equal(planActionChain(sent, on).task.action, "review_escalation");
    assert.equal(choices(sent, on)[0], "refer");
    assert.throws(() => step(sent, { type: "approve" }, on));
  });

  it("drops approvals on payment claims and keeps the remainder after reconciliation", () => {
    const claim = step(step(ready(), { type: "approve" }), { type: "claim", status: "reported" });
    assert.deepEqual(choices(claim), ["receipt", "resolve_claim"]);
    assert.equal(planActionChain(claim, today).approved, false);
    assert.throws(() => step(claim, { type: "complete" }));
    const partial = step(claim, { type: "receipt", currency: "INR", amountMinor: 500 });
    assert.equal(planActionChain(partial, today).remainingMinor, remainingCash(start) - 500);
    const paid = step(partial, { type: "receipt", currency: "INR", amountMinor: remainingCash(partial) });
    assert.deepEqual(choices(paid), ["resolve_claim"]);
    assert.deepEqual(choices(step(paid, { type: "claim", status: "resolved_no_payment" })), []);
  });

  it("preserves the objection through refusal, referral, decline and return to review", () => {
    const refused = step(ready(), { type: "refusal", amountMinor: 100 });
    assert.match(planActionChain(refused, today).branches[0]!.when, /balance differ/);
    const blocked = step(refused, { type: "contact", status: "objected" });
    const pending = step(blocked, { type: "refer", owner: "Demo operator", reviewOn: "2026-12-19" });
    assert.equal(planActionChain(pending, today).task.kind, "wait");
    assert.equal(planActionChain(pending, "2026-12-19").suggested, null);
    assert.ok(choices(pending).includes("decline_referral"));
    const declined = step(pending, { type: "decline_referral" });
    assert.deepEqual(choices(declined), ["refer", "end_referral", "receipt"]);
    const returned = step(declined, { type: "end_referral" });
    assert.deepEqual(choices(returned), ["claim", "receipt", "refer"]);
    assert.equal(returned.contact, "objected");
    assert.equal(remainingCash(returned), remainingCash(start));
    assert.throws(() => step(returned, { type: "approve" }));
  });

  it("reconstructs the same plan after journal replay and retires old branches", () => {
    const scope = { organizationId: "demo", actorId: "operator", role: "owner" };
    const initial = appendCollectantRequest([], { kind: "enroll", requestId: "a", caseId: start.id, intake: start.intake }, scope, today);
    const current = appendCollectantRequest(initial.events, { kind: "command", caseId: start.id, requestId: "b", command: {
      type: "dispute", open: true, reference: "sample", expectedRevision: 1,
    } }, scope, today);
    const replay = replayCollectantJournal(current.events, scope.organizationId, start.id);
    assert.deepEqual(planActionChain(replay.state, today), planActionChain(current.state, today));
    assert.deepEqual(choices(replay.state), ["resolve_dispute", "claim"]);
    assert.equal(planActionChain(replay.state, today).revision, 2);
  });
});

it("returns a partially paid refusal to allocation review when the transfer claim is resolved", () => {
  const refused = step(start, { type: "refusal", amountMinor: 4850000 });
  const claim = step(refused, { type: "claim", status: "reported" });
  assert.equal(remainingCash(claim), 4850000);
  const partial = step(claim, { type: "receipt", amountMinor: 3850000, currency: "INR" });
  assert.equal(planActionChain(partial, today).task.action, "verify_claim");
  const reviewed = step(partial, { type: "claim", status: "resolved_no_payment" });
  const plan = planActionChain(reviewed, today);
  assert.equal(plan.remainingMinor, 1000000);
  assert.equal(plan.receivedMinor, 3850000);
  assert.equal(plan.task.title, "Review the payment refusal");
  assert.equal(plan.branches[0]?.when, "Refusal and balance differ");
  assert.equal(plan.approved, false);
  assert.equal(reviewed.refusal?.amountMinor, 4850000);
});
