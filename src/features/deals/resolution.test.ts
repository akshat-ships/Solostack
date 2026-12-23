import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, on } from "../../app/deal-preview/sample";
import { payerContext, availableUpdates, dealTask, replay, type Change, type Entry } from "./model";
import { caseBrief, progress, workQueue } from "./recovery";
import { calendarText } from "./schedule";
import { mixedReplyReview, reviewReply } from "./reply";
import { quickUpdates } from "./plan";
import { paymentDraft } from "./drafts";

type Update = Extract<Change, { type: "update" }>;
function update(action: Update["action"], fields: Partial<Update> = {}): Entry {
  return { on, change: { type: "update", source: "Private source", action, ...fields } };
}
function after(id: string, ...updates: Entry[]) {
  const original = initial.find((d) => d.id === id)!;
  return replay({ id, entries: [...original.entries, ...updates] });
}
const credit = update("receipt", { amount: 2000000 });
const split = update("position", { amount: 500000, acknowledged: 2500000 });
const admitted = update("position", { acknowledged: 500000 });
const date = "2026-12-22";
const later = update("reviewLater", { date });
const commitment = update("recommit", { amount: 500000, date });

test("after a credit the creator can confirm a new split without treating it as money", () => {
  const paid = after("disputed", credit);
  assert.equal(dealTask(paid, on).title, "Check the remaining split");
  const revised = after("disputed", credit, split);
  assert.equal(revised.disputedPart?.needsAllocation, false);
  assert.equal(revised.disputedPart?.accepted?.amount, 2500000);
  assert.equal(progress(revised)?.received, 2000000);
  assert.equal(progress(revised)?.open, 3000000);
  assert.equal(paymentDraft(revised, on, false, "English"), null);
  assert.doesNotMatch(caseBrief(revised, on, false), /Private source/);
  assert.throws(() =>
    after("disputed", credit, update("position", { amount: 500001, acknowledged: 2500000 })),
  );
  assert.throws(() => after("disputed", credit, admitted));
  const changed = after("disputed", credit, split, update("position", { amount: 600000 }));
  assert.equal(changed.disputedPart?.accepted, undefined);
  const corrected = after("disputed", credit, split, {
    on,
    change: {
      type: "correct",
      target: paid.entries.length,
      previous: 2000000,
      amount: 1900000,
      source: "Correction",
    },
  });
  assert.equal(corrected.disputedPart?.needsAllocation, true);
  assert.equal(progress(corrected)?.open, 3100000);
});

test("an explicit refusal and acknowledgement can refer to the very same unpaid fee", () => {
  const refusal = after("refusal", admitted);
  assert.equal(refusal.admission?.amount, 500000);
  assert.equal(refusal.recovery?.refusal?.amountMinor, 500000);
  assert.equal(progress(refusal)?.received, 0);
  assert.equal(progress(refusal)?.open, 500000);
  assert.equal(paymentDraft(refusal, on, false, "English"), null);
  assert.throws(() => after("refusal", update("position", { acknowledged: 500001 })));
  assert.throws(() => after("refusal", split));
  assert.throws(() => after("winter", admitted));
  const paid = after("refusal", admitted, update("receipt", { amount: 500000 }));
  assert.equal(paid.admission, undefined);
  assert.equal(progress(paid)?.open, 0);
  assert.ok(!availableUpdates(paid, on).includes("position"));
});

test("a confirmed full promise can replace a refusal atomically, preserving the old history", () => {
  const revised = after("refusal", admitted, commitment);
  assert.equal(revised.admission, undefined);
  assert.equal(revised.recovery?.refusal, undefined);
  assert.equal(revised.recovery?.policy.promise?.date, date);
  assert.equal(progress(revised)?.received, 0);
  assert.equal(dealTask(revised, date).reviewOn, "2026-12-23");
  assert.equal(dealTask(revised, date).kind, "wait");
  assert.notEqual(dealTask(revised, "2026-12-23").kind, "wait");
  assert.equal(paymentDraft(revised, on, false, "English"), null);
  assert.throws(() => after("refusal", update("recommit", { amount: 499999, date })));
  assert.throws(() => after("refusal", update("recommit", { amount: 500000, date: "2026-12-19" })));
  assert.ok(!availableUpdates(after("refusal"), on, true).includes("recommit"));
  for (const hold of ["pause", "claim", "dispute", "object"] as const)
    assert.throws(() => after("refusal", update(hold), commitment));
});

test("private reviews return to Today without enabling contact and yield to a fresh claim", () => {
  for (const id of ["refusal", "disputed"]) {
    const review = after(id, later);
    const queue = workQueue([review], on);
    assert.equal(queue[0].queue, "Waiting");
    assert.equal(queue[0].review, date);
    assert.equal(workQueue([review], date)[0].queue, "Today");
    assert.equal(dealTask(review, date).kind, "review");
    assert.equal(paymentDraft(review, date, false, "English"), null);
    const exported = calendarText(queue, on, new Date(on));
    assert.match(exported, /DATE:20261222/);
    assert.ok(!exported.includes(review.name) && !exported.includes(review.payer));
    const claim = after(id, later, update("claim"));
    assert.equal(claim.privateReview, undefined);
    assert.equal(dealTask(claim, on).action, "verify_claim");
    assert.throws(() => after(id, update("claim"), later));
    assert.throws(() => after(id, update("reviewLater", { date: on })));
  }
  assert.throws(() => after("winter", later));
});

test("full credit during a dispute prompts a separate decision to close it", () => {
  const paid = update("receipt", { amount: 5000000 });
  const before = after("disputed", paid);
  assert.equal(progress(before)?.open, 0);
  assert.deepEqual(quickUpdates(before, on, false), ["resolve"]);
  assert.equal(workQueue([before], on)[0].queue, "Today");
  const resolved = after("disputed", paid, update("resolve"));
  assert.equal(workQueue([resolved], on)[0].queue, "Settled");
  assert.equal(progress(resolved)?.received, 5000000);
});
test("new disputes and refusals record explicit amounts with the initial statement", () => {
  const refusal = after("winter", update("refusal", { amount: 1500000, acknowledged: 1500000 }));
  assert.equal(refusal.admission?.amount, 1500000);
  const disputed = after("winter", update("dispute", { amount: 500000, acknowledged: 1000000 }));
  assert.equal(disputed.disputedPart?.accepted?.amount, 1000000);
  assert.equal(progress(refusal)?.open, 1500000);
  assert.equal(progress(disputed)?.open, 1500000);
  assert.throws(() => after("winter", update("dispute", { amount: 500000, acknowledged: 1000001 })));
  assert.throws(() => after("winter", update("dispute", { acknowledged: 1000000 })));
});

test("mixed replies offer one review of the stop request and eligible issue", () => {
  const choose = (message: string, id = "winter", ...changes: Entry[]) =>
    mixedReplyReview(reviewReply(message), availableUpdates(after(id, ...changes), on));
  const refusal = "We will not pay. Stop contacting us.";
  const dispute = "We dispute the work. Do not contact us.";
  assert.equal(choose(refusal)?.action, "refusal");
  assert.equal(choose(refusal)?.stopContact, true);
  assert.equal(choose(dispute)?.action, "dispute");
  assert.equal(choose(dispute)?.stopContact, true);
  assert.equal(choose("Payment nahi karenge, call mat karo.")?.action, "refusal");
  assert.equal(choose(refusal, "refusal")?.action, "object");
  assert.equal(choose(dispute, "disputed")?.action, "object");
  assert.equal(choose(dispute, "winter", update("object"))?.stopContact, false);
  assert.equal(choose(dispute, "winter", update("object"))?.action, "dispute");
  assert.equal(
    choose("Stop contacting us. We already paid. We dispute the amount.")?.action,
    "objectClaim",
  );
  assert.equal(choose("Stop contacting us. We already paid. We dispute the amount.")?.more, true);
  assert.equal(choose("We dispute the scope. We will not pay."), null);
});

test("a joint stop request survives resolving a dispute or refusal and preserves private receipts", () => {
  for (const type of ["refusal", "dispute"] as const) {
    const issue = update(type, { amount: 500000, stopContact: true });
    const combined = after("winter", issue);
    assert.equal(combined.recovery?.contact, "objected");
    assert.equal(combined.entries.length, after("winter").entries.length + 1);
    assert.equal(progress(combined)?.open, 1500000);
    assert.equal(paymentDraft(combined, on, false, "English"), null);
    assert.match(caseBrief(combined, on, false), /Contact stopped/);
    assert.equal(
      payerContext([combined], { ...after("refusal"), payer: " " + combined.payer.toUpperCase() + " " })
        .restricted,
      true,
    );
    const resolved = update(type === "refusal" ? "changed" : "resolve");
    const revised = after("winter", issue, resolved, update("receipt", { amount: 250000 }));
    assert.equal(progress(revised)?.open, 1250000);
    assert.equal(revised.recovery?.contact, "objected");
    assert.ok(!availableUpdates(revised, on).includes("authorize"));
    assert.equal(paymentDraft(revised, on, false, "English"), null);
    assert.throws(() => after("winter", issue, resolved, issue));
  }
  assert.throws(() => after("winter", update("receipt", { amount: 100000, stopContact: true })));
});

test("funding changes the request only where the agency payment was relevant", () => {
  const funded = update("upstream");
  const agency = update("blocker", { blocker: "agency_dependency" });
  const revised = after("winter", agency, funded);
  assert.equal(dealTask(revised, on).title, "Confirm the agency’s transfer date");
  assert.match(paymentDraft(revised, on, false, "English")!, /Which payment run/);
  assert.equal(progress(revised)?.open, 1500000);
  assert.equal(progress(revised)?.received, 2000000);
  const approval = after("winter", update("sent"), funded);
  assert.equal(dealTask(approval, "2026-12-24").kind, "review");
  assert.equal(paymentDraft(approval, "2026-12-24", false, "English"), null);
  const hold = after("winter", agency, update("object"), funded);
  assert.equal(paymentDraft(hold, on, false, "English"), null);
});

test("when both transfers are reported, prioritise the creator's bank check without inventing a stop request", () => {
  const hints = reviewReply("The brand has paid us. We already paid you.");
  const next = mixedReplyReview(hints, availableUpdates(after("winter"), on));
  assert.equal(next?.action, "claim");
  assert.equal(next?.stopContact, false);
  assert.equal(next?.more, true);
  const result = after("winter", update("claim"));
  assert.equal(dealTask(result, on).action, "verify_claim");
  assert.equal(progress(result)?.open, 1500000);
});
