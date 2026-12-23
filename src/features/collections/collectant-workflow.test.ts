import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cashReceived, collectionPath, collectantExamples, enrollCollectant, hasCurrentApproval, nextCollectantTask, parseMinor, remainingCash, reviewerAssessment, transitionCollectant, verifierAssessment, type CollectantCase, type WorkflowCommand } from "./collectant-workflow";

const today = "2026-12-06";
type Input = WorkflowCommand extends infer C ? C extends WorkflowCommand ? Omit<C, "expectedRevision" | "reference"> : never : never;
const step = (c: CollectantCase, cmd: Input, date = today, reference = `sample-${c.revision}`) => transitionCollectant(c, { ...cmd, expectedRevision: c.revision, reference }, date);
const ready = (c = collectantExamples(today)[0]!) => step(step(c, { type: "evidence", kind: "obligor" }), { type: "contact", status: "authorized" });

describe("Collectant offline resolution workflows", () => {
  it("rejects duplicate external reference and malformed monetary/date input", () => {
    const c = collectantExamples(today)[0]!;
    assert.throws(() => enrollCollectant([c], "new", { ...c.intake, payer: ` ${c.intake.payer.toUpperCase()} ` }, today));
    assert.throws(() => enrollCollectant([], "new", { ...c.intake, dueDate: "2026-02-30" }, today));
    for (const value of ["0", "1.001", "-5", "Infinity", "1e5"]) assert.throws(() => parseMinor(value));
    assert.equal(parseMinor("123.45"), 12345);
  });
  it("collects missing-document blocker, approval and actual action separately", () => {
    let c = ready();
    assert.equal(nextCollectantTask(c, today).action, "resolve_document");
    assert.throws(() => step(c, { type: "complete" }));
    c = step(c, { type: "approve" });
    assert.equal(c.policy.attempts, 0); assert.equal(cashReceived(c), 0);
    const approved = c;
    c = step(c, { type: "complete" });
    assert.equal(c.policy.attempts, 1); assert.equal(c.approval, null);
    assert.equal(nextCollectantTask(c, today).reviewOn, "2026-12-09");
    assert.throws(() => step(approved, { type: "complete" }, "2026-12-07"));
    assert.throws(() => transitionCollectant(c, { type: "approve", expectedRevision: approved.revision, reference: "stale" }, today));
  });
  it("requires ghosted-case evidence and never circumvents a contact objection", () => {
    let c = ready(collectantExamples(today)[1]!);
    assert.equal(collectionPath(c), "recover"); assert.deepEqual(reviewerAssessment(c).missing, ["agreement", "delivery"]);
    assert.equal(nextCollectantTask(c, today).kind, "review");
    c = step(step(c, { type: "evidence", kind: "agreement" }), { type: "evidence", kind: "delivery" });
    assert.equal(nextCollectantTask(c, today).kind, "proposal");
    c = step(step(c, { type: "approve" }), { type: "contact", status: "objected" });
    assert.equal(c.approval, null); assert.equal(nextCollectantTask(c, today).title, "Stop contact and review options");
    assert.throws(() => step(c, { type: "contact", status: "authorized" }));
    assert.throws(() => step(c, { type: "complete" }));
    c = step(c, { type: "refer", owner: "A", reviewOn: today });
    assert.equal(nextCollectantTask(c, today).kind, "review");
    assert.equal(cashReceived(c), 0);
    c = step(c, { type: "end_referral" });
    assert.equal(c.contact, "objected");
    assert.throws(() => step(c, { type: "approve" }));
  });
  it("does not count agency upstream funds or payer claim as received cash", () => {
    let c = ready(collectantExamples(today)[2]!);
    assert.equal(collectionPath(c), "coordinate"); assert.equal(nextCollectantTask(c, today).action, "clarify_dependency");
    c = step(c, { type: "upstream_claim" }); assert.equal(remainingCash(c), c.intake.cashDueMinor);
    c = step(c, { type: "claim", status: "reported" }); assert.equal(nextCollectantTask(c, today).owner, "Verifier");
    assert.equal(verifierAssessment(c).independentVerification, false); assert.throws(() => step(c, { type: "approve" }));
    c = step(c, { type: "claim", status: "resolved_no_payment" }); assert.equal(cashReceived(c), 0);
  });
  it("tracks commitments, partial receipts, duplicate evidence and balance reconciliation", () => {
    let c = ready();
    c = step(c, { type: "promise", amountMinor: 100000, date: "2026-12-08" });
    assert.equal(nextCollectantTask(c, today).reviewOn, "2026-12-09");
    assert.equal(nextCollectantTask(c, "2026-12-09").action, "follow_up_commitment");
    c = step(c, { type: "receipt", amountMinor: 50000, currency: "INR" }, today, "fictional-receipt");
    assert.equal(nextCollectantTask(c, today).action, "review_balance");
    assert.throws(() => step(c, { type: "receipt", amountMinor: 50000, currency: "INR" }, today, " FICTIONAL-RECEIPT "));
    assert.throws(() => step(c, { type: "receipt", amountMinor: 50000, currency: "USD" }));
    assert.throws(() => step(c, { type: "receipt", amountMinor: remainingCash(c) + 1, currency: "INR" }));
    c = step(c, { type: "reconcile_commitment" }); assert.equal(c.policy.promise, null);
    c = step(c, { type: "receipt", amountMinor: remainingCash(c), currency: "INR" });
    assert.equal(nextCollectantTask(c, today).kind, "closed"); assert.equal(verifierAssessment(c).status, "operator_attested"); assert.equal(verifierAssessment(c).independentVerification, false);
  });
  it("invalidates approvals when disputed, paused or new evidence is added and caps attempts", () => {
    let c = step(ready(), { type: "approve" });
    c = step(c, { type: "dispute", open: true }); assert.equal(c.approval, null); assert.equal(nextCollectantTask(c, today).action, "review_dispute");
    c = step(c, { type: "dispute", open: false }); c = step(c, { type: "pause", paused: true });
    assert.equal(nextCollectantTask(c, today).kind, "wait"); assert.throws(() => step(c, { type: "approve" }));
    c = step(c, { type: "pause", paused: false });
    for (const date of [today, "2026-12-09", "2026-12-12"]) c = step(step(c, { type: "approve" }, date), { type: "complete" }, date);
    assert.equal(c.policy.attempts, 3); assert.equal(collectionPath(c), "recover"); assert.equal(nextCollectantTask(c, "2026-12-15").kind, "review");
  });
  it("requires a fresh day-specific approval and drops contact authority when unknown", () => {
    let c = step(ready(), { type: "approve" });
    assert.equal(hasCurrentApproval(c, today), true);
    assert.equal(hasCurrentApproval(c, "2026-12-07"), false);
    c = step(c, { type: "approve" }, "2026-12-07");
    assert.equal(hasCurrentApproval(c, "2026-12-07"), true);
    c = step(c, { type: "contact", status: "unknown" }, "2026-12-07");
    assert.equal(nextCollectantTask(c, "2026-12-07").action, "verify_contact");
    assert.throws(() => step(c, { type: "approve" }, "2026-12-07"));
  });
  it("keeps outstanding claims separate from full attested receipts and closures", () => {
    let c = step(ready(), { type: "claim", status: "reported" });
    c = step(c, { type: "receipt", amountMinor: remainingCash(c), currency: "INR" });
    assert.equal(remainingCash(c), 0);
    assert.equal(nextCollectantTask(c, today).action, "verify_claim");
    c = step(c, { type: "claim", status: "resolved_no_payment" });
    assert.equal(nextCollectantTask(c, today).kind, "closed");
    assert.throws(() => step(c, { type: "approve" }));
  });
});
