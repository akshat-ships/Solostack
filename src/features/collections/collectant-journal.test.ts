import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { collectantCommandSchema, collectantRequestSchema } from "./collectant-command-schema";
import { appendCollectantRequest, collectantSourceKey, replayCollectantJournal, type CaseJournal, type CollectantScope } from "./collectant-journal";
import { collectantExamples, nextCollectantTask, remainingCash, type WorkflowCommand } from "./collectant-workflow";

const today = "2026-12-06";
const scope = { organizationId: "org-a", actorId: "operator-a", role: "owner" };
const enroll = { kind: "enroll", caseId: "case-a", requestId: "enroll-a", intake: collectantExamples(today)[0]!.intake } as const;
const start = () => appendCollectantRequest([], enroll, scope, today);
type CommandInput = WorkflowCommand extends infer C ? C extends WorkflowCommand ? Omit<C, "expectedRevision" | "reference"> : never : never;
const request = (revision: number, body: CommandInput, id = `req-${revision}`) => ({ kind: "command", caseId: "case-a", requestId: id, command: { expectedRevision: revision, reference: `evidence-${revision}`, ...body } } as const);
const add = (events: CaseJournal, body: CommandInput, on = today, who: CollectantScope = scope) => appendCollectantRequest(events, request(events.length, body), who, on);

describe("Collectant command boundary", () => {
  it("strictly parses caller intent and rejects authority or financial overrides", () => {
    for (const extra of [{ actorId: "another" }, { organizationId: "org-b" }, { on: today }, { approval: true }, { action: "request_status" }, { cashReceived: 1000 }, { verified: true }]) {
      assert.equal(collectantCommandSchema.safeParse({ expectedRevision: 1, reference: "sample", type: "approve", ...extra }).success, false);
    }
    assert.equal(collectantRequestSchema.safeParse({ ...enroll, scope }).success, false);
    assert.equal(collectantCommandSchema.safeParse({ expectedRevision: 1, reference: "sample", type: "dispute", open: "false" }).success, false);
    assert.equal(collectantCommandSchema.safeParse({ expectedRevision: 1, reference: "sample", type: "promise", date: "2026-02-30", amountMinor: 100 }).success, false);
    assert.equal(collectantCommandSchema.safeParse({ expectedRevision: 1, reference: "sample", type: "receipt", currency: "INR", amountMinor: 1.5 }).success, false);
    assert.equal(collectantCommandSchema.safeParse({ expectedRevision: 1, reference: "sample", type: "send" }).success, false);
  });
  it("records independent intake checks with their sources and no implicit approval", () => {
    const payerEvidence = "Signed contract";
    const initialContact = { status: "authorized", reference: "Finance permission" } as const;
    const submit = (fields: object) => appendCollectantRequest([], { ...enroll, intake: { ...enroll.intake, ...fields } }, scope, today);
    assert.equal(submit({ payerEvidence }).state.contact, "unknown");
    assert.equal(nextCollectantTask(submit({ initialContact }).state, today).kind, "review");
    const both = submit({ payerEvidence, initialContact });
    assert.equal(both.state.facts.obligor, payerEvidence);
    assert.equal(both.state.policy.contactVerified, true);
    assert.equal(both.state.approval, null);
    assert.equal(both.state.revision, 1);
    assert.equal(nextCollectantTask(both.state, today).kind, "proposal");
    assert.deepEqual(replayCollectantJournal(both.events, scope.organizationId, enroll.caseId).state, both.state);
    const retry = { ...enroll, intake: both.state.intake };
    assert.equal(appendCollectantRequest(both.events, retry, scope, today).replayed, true);
    assert.throws(() => appendCollectantRequest(both.events, { ...retry, intake: { ...retry.intake, payerEvidence: "changed" } }, scope, today));
    for (const bad of [{ payerEvidence: " " }, { initialContact: { status: "authorized" } },
      { initialContact: { ...initialContact, reference: " " } }, { initialContact: { ...initialContact, approved: true } }])
      assert.throws(() => submit(bad));
  });

  it("keeps intake objections and refusals in force even with payer evidence", () => {
    const intake = { ...enroll.intake, payerEvidence: "Contract", initialContact: { status: "objected", reference: "Reply" } } as const;
    const held = appendCollectantRequest([], { ...enroll, intake }, scope, today);
    assert.match(nextCollectantTask(held.state, today).title, /Stop contact/);
    assert.throws(() => add(held.events, { type: "contact", status: "authorized" }));
    const refused = appendCollectantRequest([], { ...enroll, intake: { ...intake,
      initialRefusal: { amountMinor: intake.cashDueMinor, reference: "No payment" } } }, scope, today);
    assert.match(nextCollectantTask(refused.state, today).title, /payment refusal/);
    assert.match(nextCollectantTask(refused.state, today).detail, /objection/);
    assert.equal(remainingCash(refused.state), intake.cashDueMinor);
  });

  it("preserves exact idempotency even after a later action or date rollover", () => {
    const first = start();
    const command = request(1, { type: "evidence", kind: "obligor" });
    const second = appendCollectantRequest(first.events, command, scope, today);
    const third = add(second.events, { type: "contact", status: "authorized" });
    const retry = appendCollectantRequest(third.events, command, scope, "2026-12-07");
    assert.equal(retry.replayed, true); assert.equal(retry.receipt.revision, 2); assert.equal(retry.appended, null);
    assert.deepEqual(retry.state, third.state);
    assert.throws(() => appendCollectantRequest(third.events, { ...command, command: { ...command.command, reference: "different" } }, scope, today));
    assert.throws(() => appendCollectantRequest(third.events, command, { ...scope, actorId: "other-operator" }, today));
    assert.throws(() => appendCollectantRequest(third.events, { ...command, requestId: "new-stale-id" }, scope, today));
    const retriedEnrollment = appendCollectantRequest(third.events, enroll, scope, today);
    assert.equal(retriedEnrollment.receipt.revision, 1); assert.equal(retriedEnrollment.replayed, true);
  });
  it("replays full multi-actor history including claims, approvals, receipts and closure", () => {
    let j = start();
    j = add(j.events, { type: "evidence", kind: "obligor" });
    j = add(j.events, { type: "contact", status: "authorized" }, today, { ...scope, actorId: "operator-b" });
    j = add(j.events, { type: "approve" });
    j = add(j.events, { type: "complete" });
    j = add(j.events, { type: "claim", status: "reported" }, "2026-12-07");
    j = add(j.events, { type: "receipt", amountMinor: 100, currency: "INR" }, "2026-12-07");
    j = add(j.events, { type: "claim", status: "resolved_no_payment" }, "2026-12-07");
    j = add(j.events, { type: "close", reason: "unresolved" }, "2026-12-07");
    const serialized = JSON.parse(JSON.stringify(j.events));
    const restored = replayCollectantJournal(serialized, scope.organizationId, enroll.caseId);
    assert.deepEqual(restored.state, j.state);
    assert.equal(restored.events[2]!.actorId, "operator-b");
    assert.equal(restored.state.policy.attempts, 1); assert.equal(remainingCash(restored.state), enroll.intake.cashDueMinor - 100);
    assert.equal(nextCollectantTask(restored.state, "2026-12-07").kind, "closed");
    assert.equal(restored.state.audit.length, restored.events.length);
  });
  it("rejects drift, missing events, incorrect scope and unsupported versions", () => {
    const j = add(start().events, { type: "evidence", kind: "obligor" });
    for (const data of [[], j.events.slice(1), [...j.events].reverse(), [...j.events, j.events[1]], [j.events[0], { ...j.events[1], revision: 3 }], [j.events[0], { ...j.events[1], schemaVersion: 2 }], [j.events[0], { ...j.events[1], policyVersion: 2 }], [j.events[0], { ...j.events[1], organizationId: "org-b" }], [j.events[0], { ...j.events[1], caseId: "different" }], [j.events[0], { ...j.events[1], on: "2026-12-05" }]]) {
      assert.throws(() => replayCollectantJournal(data, scope.organizationId, enroll.caseId));
    }
    assert.throws(() => replayCollectantJournal(j.events, "org-b", enroll.caseId));
    assert.throws(() => appendCollectantRequest(j.events, request(2, { type: "approve" }), { ...scope, role: "viewer" }, today));
    assert.throws(() => replayCollectantJournal(Array(1001).fill(j.events[0]), scope.organizationId, enroll.caseId));
  });
  it("normalizes a source key without joining amounts or different payer identities", () => {
    const initial = start().state;
    const another = appendCollectantRequest([], { ...enroll, caseId: "case-b", intake: { ...enroll.intake, payer: ` ${enroll.intake.payer.toUpperCase()} `, cashDueMinor: 500 } }, scope, today).state;
    assert.equal(collectantSourceKey(initial), collectantSourceKey(another));
    assert.notEqual(collectantSourceKey(initial), collectantSourceKey({ ...another, intake: { ...another.intake, payer: "Different payer" } }));
  });
});

describe("Recovery continuity", () => {
  it("retains legacy closure only for historical replay", () => {
    const j = start();
    assert.throws(() => add(j.events, { type: "close", reason: "referred" }));
    const old = { schemaVersion: 1, policyVersion: 1, organizationId: scope.organizationId, actorId: scope.actorId, on: today, ...request(1, { type: "close", reason: "referred" }), revision: 2 };
    assert.equal(replayCollectantJournal([...j.events, old], scope.organizationId, enroll.caseId).state.closed, "referred");
  });

  it("starts with a partial refusal and keeps the unpaid amount through a claim review", () => {
    let j = add(start().events, { type: "refusal", amountMinor: 1_000_000 });
    assert.equal(nextCollectantTask(j.state, today).title, "Review the payment refusal");
    assert.equal(j.state.policy.attempts, 0);
    j = add(j.events, { type: "claim", status: "reported" });
    assert.equal(nextCollectantTask(j.state, today).owner, "Verifier");
    j = add(j.events, { type: "receipt", amountMinor: 3_850_000, currency: "INR" });
    j = add(j.events, { type: "claim", status: "resolved_no_payment" });
    assert.equal(remainingCash(j.state), 1_000_000);
    assert.equal(j.state.refusal?.amountMinor, 1_000_000);
    assert.equal(nextCollectantTask(j.state, today).kind, "review");
  });

  it("invalidates approval, tracks referral and reconciles receipts independently", () => {
    let j = add(start().events, { type: "evidence", kind: "obligor" });
    j = add(j.events, { type: "contact", status: "authorized" });
    j = add(j.events, { type: "approve" });
    const balance = remainingCash(j.state);
    assert.throws(() => add(j.events, { type: "refusal", amountMinor: balance + 1 }));
    j = add(j.events, { type: "refusal", amountMinor: balance });
    assert.equal(j.state.approval, null);
    assert.equal(j.state.policy.disputed, false);
    assert.equal(j.state.contact, "authorized");
    assert.throws(() => add(j.events, { type: "complete" }));
    assert.throws(() => add(j.events, { type: "approve" }));
    assert.throws(() => add(j.events, { type: "refer", owner: "A", reviewOn: "2026-12-05" }));
    j = add(j.events, { type: "refer", owner: "A", reviewOn: "2026-12-08" });
    assert.equal(nextCollectantTask(j.state, today).kind, "wait");
    assert.equal(nextCollectantTask(j.state, "2026-12-08").kind, "review");
    j = add(j.events, { type: "decline_referral" });
    assert.equal(nextCollectantTask(j.state, today).kind, "review");
    assert.equal(remainingCash(j.state), balance);
    j = add(j.events, { type: "refer", owner: "B", reviewOn: today });
    j = add(j.events, { type: "referral_update", status: "accepted", reviewOn: today });
    assert.throws(() => add(j.events, { type: "decline_referral" }));
    j = add(j.events, { type: "resolve_refusal" });
    assert.throws(() => add(j.events, { type: "approve" }));
    j = add(j.events, { type: "receipt", amountMinor: 100, currency: "INR" });
    assert.equal(remainingCash(j.state), balance - 100);
    assert.equal(j.state.referral?.owner, "B");
    assert.equal(j.receipt.policyVersion, 2);
    assert.throws(() => replayCollectantJournal([...j.events.slice(0,-1), { ...j.receipt, policyVersion: 1 }], scope.organizationId, enroll.caseId));
    j = add(j.events, { type: "receipt", amountMinor: balance - 100, currency: "INR" });
    assert.equal(nextCollectantTask(j.state, today).kind, "closed");
    assert.deepEqual(replayCollectantJournal(j.events, scope.organizationId, enroll.caseId).state, j.state);
  });
});

describe("Commitment history available to the recovery planner", () => {
  it("replays only elapsed dates with no recorded receipt when superseded", () => {
    let j = add(start().events, { type: "promise", date: "2026-12-09", amountMinor: 500 });
    j = add(j.events, { type: "promise", date: today, amountMinor: 500 });
    j = add(j.events, { type: "promise", date: "2026-12-07", amountMinor: 500 }, "2026-12-07");
    j = add(j.events, { type: "receipt", amountMinor: 250, currency: "INR" }, "2026-12-07");
    j = add(j.events, { type: "promise", date: "2026-12-08", amountMinor: 250 }, "2026-12-08");
    j = add(j.events, { type: "refusal", amountMinor: remainingCash(j.state) }, "2026-12-09");
    const restored = replayCollectantJournal(j.events, scope.organizationId, enroll.caseId);
    assert.deepEqual(restored.state.elapsedPromiseDates, [today, "2026-12-08"]);
    assert.equal(restored.state.policy.promise, null);
    assert.equal(remainingCash(restored.state), enroll.intake.cashDueMinor - 250);
  });
});
