import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, estimate, replay, type Change } from "./model";
import { nextCollectantTask, remainingCash } from "../collections/collectant-workflow";

const on = "2026-12-20";
const source = "Brief 4";
const offer = { scope: "Two reels", fee: 3500000, terms: "30 days after publication", usage: "Organic" };
const start = { type: "start", name: "Winter", payer: "Studio", source, offer } as const;
const opening = { due: "2026-12-02", blocker: "unknown" } as const;
const unpaid = { ...start, opening };
const collect = { type: "collect", source, balance: 3500000, ...opening } as const;
const receipt = { type: "update", action: "receipt", amount: 2000000, source: "Credit 42" } as const;
const run = (...events: Change[]) =>
  replay({ id: "external", entries: events.map((change) => ({ on, change })) });

test("unconfirmed changes cannot enter collections", () => {
  const rev = {
    type: "compare",
    source: "PDF",
    offer: { ...offer, terms: "After brand payment", usage: "One year" },
  } as const;
  assert.deepEqual(compare(offer, rev.offer), ["usage", "terms"]);
  assert.throws(() => run(start, collect));
  assert.throws(() => run(start, rev, collect));
  assert.equal(
    run(start, rev, { type: "confirm", source, useDraft: false }, collect).offer.terms,
    offer.terms,
  );
});
test("reported transfer survives a separate partial receipt", () => {
  const d = run(unpaid, { type: "update", action: "claim", source }, receipt);
  assert.equal(remainingCash(d.recovery!), 1500000);
  assert.equal(nextCollectantTask(d.recovery!, on).action, "verify_claim");
  assert.throws(() => run(unpaid, receipt, { ...receipt, amount: 1000 }));
  assert.throws(() => run(unpaid, receipt, { ...receipt, source: "Credit 43" }));
});
test("a new promise cannot override a refusal", () => {
  assert.throws(() =>
    run(
      unpaid,
      { type: "update", action: "refusal", source, amount: 3500000 },
      { type: "update", action: "promise", source, date: on, amount: 10000 },
    ),
  );
});
test("private floor uses minor currency units", () => {
  assert.deepEqual(estimate(500000, 8, 80000, 50000), { floor: 690000, hourly: 56250, gap: 190000 });
});

import { reviewReply } from "./reply";
test("a payment report never suggests a receipt and overlapping restrictions persist", () => {
  assert.deepEqual(
    reviewReply("We already paid. Stop contacting me.").map((h) => h.action),
    ["object", "claim"],
  );
  assert.deepEqual(reviewReply("We will pay once the campaign closes"), []);
  assert.equal(reviewReply("Please resend the invoice")[0]?.blocker, "missing_document");
  const d = run(
    unpaid,
    { type: "update", action: "object", source },
    { type: "update", action: "claim", source },
    receipt,
  );
  assert.equal(d.recovery?.contact, "objected");
  assert.equal(d.recovery?.pendingClaim, source);
  assert.notEqual(nextCollectantTask(d.recovery!, on).kind, "proposal");
});
test("an edited draft needs new confirmation even after an agreement", () => {
  const confirm = { type: "confirm", source, useDraft: false } as const;
  const revise = { type: "compare", offer: { ...offer, fee: 2500000 }, source } as const;
  assert.throws(() => run(start, confirm, revise, collect));
  assert.throws(() => run(start, confirm, revise, { ...confirm, useDraft: true }, collect));
  const d = run(
    start,
    confirm,
    revise,
    { ...confirm, useDraft: true },
    { ...collect, balance: 1800000 },
  );
  assert.equal(d.offer.fee, 2500000);
  assert.equal(remainingCash(d.recovery!), 1800000);
});

import { payerContext, summary } from "./model";
test("a repeat offer keeps prior credits separate and surfaces earlier contact objections", () => {
  const paid = run(unpaid, { type: "update", action: "object", source }, receipt, {
    ...receipt,
    source: "Credit 44",
    amount: 1500000,
  });
  const fresh = { ...run({ ...start, payer: "STUDIO", name: "Spring" }), id: "repeat" };
  const unrelated = { ...run({ ...unpaid, payer: "Studio B" }), id: "unrelated" };
  assert.equal(summary(paid, on).title, "Received");
  assert.deepEqual(payerContext([fresh, paid, unrelated], fresh), {
    restricted: true,
    balances: 1,
    remaining: 0,
  });
  assert.equal(fresh.confirmed, false);
  assert.equal(fresh.recovery, undefined);
});

import { creditOwner } from "./model";
const correct = {
  type: "correct",
  target: 2,
  previous: 2000000,
  amount: 1250000,
  source: "Amount typo",
} as const;
const lastCredit = { ...receipt, source: "Final", amount: 1500000 } as const;
test("correction reopens a fully credited case on hold and keeps the original entries", () => {
  const d = run(unpaid, receipt, lastCredit, correct);
  assert.equal(remainingCash(d.recovery!), 750000);
  assert.equal(nextCollectantTask(d.recovery!, on).kind, "wait");
  assert.equal(d.recovery!.policy.paused, true);
  assert.deepEqual(d.entries[1].change, receipt);
  assert.deepEqual(d.creditEntries, [2, 3]);
  assert.equal(creditOwner([d], "  CREDIT    42 ")?.id, d.id);
  assert.throws(() => run(unpaid, receipt, lastCredit, correct, correct), /changed/);
  assert.throws(() => run(unpaid, receipt, lastCredit, { ...correct, amount: 2000001 }), /exceed/);
  assert.throws(() => run(unpaid, receipt, { ...correct, amount: 2000000 }), /Change the amount/);
  assert.throws(() => run(unpaid, receipt, { ...correct, target: 3 }), /changed/);
});
test("voided credit may be re-entered without an old correction targeting its replacement", () => {
  const remove = { ...correct, amount: 0 };
  const d = run(unpaid, receipt, lastCredit, remove);
  assert.equal(creditOwner([d], receipt.source), undefined);
  assert.deepEqual(d.creditEntries, [3]);
  assert.equal(remainingCash(d.recovery!), 2000000);
  const fixed = run(unpaid, receipt, lastCredit, remove, receipt);
  assert.equal(summary(fixed, on).title, "Received");
  assert.deepEqual(fixed.creditEntries, [3, 5]);
  assert.throws(() => run(unpaid, receipt, lastCredit, remove, receipt, remove), /changed/);
});
test("a combined reply records both protections atomically and corrections retain all restrictions", () => {
  const both = { type: "update", action: "objectClaim", source: "Payer reply" } as const;
  const d = run(unpaid, receipt, both, { type: "update", action: "dispute", source }, correct);
  assert.equal(d.recovery!.pendingClaim, both.source);
  assert.equal(d.recovery!.contact, "objected");
  assert.equal(d.recovery!.policy.disputed, true);
  assert.equal(remainingCash(d.recovery!), 2250000);
  assert.throws(() => run(unpaid, both, both), /already recorded/);
  assert.throws(
    () => run(unpaid, receipt, both, correct, { type: "update", action: "resume", source }),
    /objection/,
  );
});
