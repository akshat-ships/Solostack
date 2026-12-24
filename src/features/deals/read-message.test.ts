import { test } from "node:test";
import assert from "node:assert/strict";
import { readMessage } from "./read-message";

const read = (text: string, unpaid: boolean) => {
  const r = readMessage(text, unpaid);
  return { ...r, values: Object.fromEntries(r.found.map((f) => [f.key, f.value])) };
};

test("an ordinary offer message gives up its fee, work, usage and payment terms", () => {
  const r = read("We can do ₹40,000 for 2 reels. 6 months usage, payment 45 days after posting.", false);
  assert.deepEqual(r.values, {
    fee: "40000",
    scope: "2 reels",
    usage: "6 months usage",
    terms: "payment 45 days after posting",
  });
  assert.equal(read("Budget is Rs 40k for a short video", false).values.fee, "40000");
  assert.equal(read("We have ₹1.5 lakh for four episodes", false).values.fee, "150000");
});

test("a late payment chat gives the client, the amount and the reason", () => {
  const r = read("Aster House: Yes, the ₹35,000 is with approvals. Will update you.\nMe: Thanks", true);
  assert.equal(r.values.payer, "Aster House");
  assert.equal(r.values.balance, "35000");
  assert.equal(r.hint?.value, "approval_pending");
  assert.equal(read("We already transferred it yesterday", true).hint?.value, "claim");
  assert.equal(read("The brand hasn’t paid us yet", true).hint?.value, "agency_dependency");
  assert.equal(read("Payment is due by 12 December 2026", true).values.due, "2026-12-12");
});

test("an amount is never read as part of the work", () => {
  const r = read("Yes, the ₹35,000 for two reels is with approvals.", true);
  assert.equal(r.values.balance, "35000");
  assert.equal(r.values.scope, "two reels");
});

test("anything ambiguous is left for the person to type", () => {
  const two = read("We paid ₹20,000 of the ₹35,000", true);
  assert.equal(two.values.balance, undefined);
  assert.equal(two.warnings.length, 1);
  assert.equal(read("We transferred ₹20,000 yesterday", true).values.balance, undefined);
  assert.equal(read("The ₹20,000 will be paid next week", true).values.balance, "20000");
  assert.equal(read("The brand hasn’t paid the ₹20,000", true).values.balance, "20000");
  assert.equal(read("Asha: hello there\nRavi: hi", true).values.payer, undefined);
  assert.deepEqual(read("See you at 5, bring 3 people", false).values, {});
  assert.equal(read("Pay by Friday", true).values.due, undefined);
  assert.equal(read("$500 for a logo", false).values.fee, undefined);
});

test("labelled lines still win and stay strict", () => {
  const r = read("Fee: ₹35,000\nDeliverables: Two reels\nThey also mentioned ₹10,000", false);
  assert.equal(r.values.fee, "35000");
  assert.equal(r.values.scope, "Two reels");
  assert.equal(read("Fee: ₹35,000\nFee: ₹40,000", false).values.fee, undefined);
});
