import { test } from "node:test";
import assert from "node:assert/strict";
import { coachReply, ladder, rungFor } from "./coach";
import { answerPushback, plan } from "./haggle";
import { clausesIn, longWait, readAgreement, replyToAgreement } from "./clauses";
import { readMessage } from "./read-message";
import { pricing } from "./terms";
import { answerClientMessage } from "../ai-workflows/client-message";
import { initial } from "../../app/deal-preview/sample";
import { replay } from "./model";

const id = (text: string) => coachReply(text)?.id;

test("the replies people really get are understood, in English and Hinglish", () => {
  const cases: [string, string][] = [
    ["Payment will be released after deducting 10% TDS", "tds"],
    ["We can pay 20k now, remaining next month", "part"],
    ["We will release 50% now and balance after campaign ends", "part"],
    ["The reels are not as per the brief", "dispute"],
    ["Payment is done, please check", "claim"],
    ["Please fill the vendor registration form", "vendor"],
    ["Your invoice has wrong GST number", "document"],
    ["Brand ne abhi payment release nahi kiya", "agency"],
    ["Rohan has left the company, please connect with finance", "person"],
    ["Cash flow is tight this month", "cash"],
    ["It is pending approval", "approval"],
    ["Our payment cycle is 45 days", "cycle"],
    ["Next week pakka kar denge", "promise"],
    ["Hum log process kar rahe hain, ho jayega", "vague"],
    ["We have not paid yet", "vague"],
  ];
  for (const [text, want] of cases) assert.equal(id(text), want, text);
  assert.equal(id("Happy Diwali to you and your family!"), undefined);
});

test("a client who says stop, or refuses, never gets a drafted message", () => {
  for (const text of ["Please don't call again", "Stop messaging me", "We will not pay this"])
    assert.equal(coachReply(text)?.answer, undefined, text);
  assert.equal(id("Please don't call again, payment is done"), "stop");
});

test("money is never treated as paid when the message says it isn’t", () => {
  for (const text of [
    "Payment will be done next week",
    "Payment not done yet",
    "Once payment is done I will tell you",
  ])
    assert.notEqual(id(text), "claim", text);
});

test("the plan moves with how late the payment is", () => {
  assert.equal(rungFor(0), -1);
  assert.equal(ladder[rungFor(1)].title, "A friendly check");
  assert.equal(ladder[rungFor(45)].title, "A firm last date");
  assert.equal(ladder[rungFor(46)].title, "Settle it or step back");
});

test("offers written the way people type them give up the fee", () => {
  const fee = (t: string) => readMessage(t, false).found.find((f) => f.key === "fee")?.value;
  assert.equal(fee("Hi! We can offer 15k for 1 reel + 3 stories"), "15000");
  assert.equal(fee("Our budget is around 40000 for a 5 page website"), "40000");
  assert.equal(fee("You have 50k followers, we would love to collab"), undefined);
  const range = readMessage("Budget is 20-25k for 2 reels", false);
  assert.equal(
    range.found.find((f) => f.key === "fee"),
    undefined,
  );
  assert.match(range.warnings.join(), /range/);
});

test("approved with a TDS cut is not recorded as waiting for approval", () => {
  assert.equal(readMessage("Hi, 35k is approved but we will deduct 10% TDS", true).hint, undefined);
});

test("the plan starts above the floor, and the first message never shows the floor", () => {
  const offer = replay(initial.find((r) => r.id === "summer")!).draft!.offer;
  const calc = pricing(offer, 25, 100000, 250000, 850000, 500000);
  const p = plan(offer, calc);
  assert.ok(p.open > p.floor && p.floor >= calc.target);
  assert.doesNotMatch(p.first, new RegExp((p.floor / 100).toLocaleString("en-IN")));
  assert.equal(answerPushback("Our budget is fixed at 15k")?.id, "fixed");
  assert.equal(answerPushback("Thoda kam kar do")?.id, "discount");
  assert.equal(answerPushback("Great, let's go ahead"), null);
});

test("a one-sided agreement is flagged clause by clause, and a fair one is left alone", () => {
  const bad = readAgreement(
    "1. The Creator shall provide unlimited revisions until the Client's satisfaction. 2. The Company shall pay INR 80,000 within ninety (90) days of receipt of payment from the Brand. 3. All copyright shall vest in the Company upon creation. 4. The Creator shall indemnify and hold harmless the Company from all losses. 5. The Company may terminate at any time without notice. 6. A penalty of Rs. 5,000 per day applies for late delivery. 7. Disputes shall be subject to arbitration seated in Singapore.",
  );
  const ids = bad.map((f) => f.id);
  for (const want of [
    "revisions",
    "pay-when-paid",
    "ip-early",
    "indemnity",
    "cancel",
    "penalty",
    "abroad",
    "slow-pay",
  ])
    assert.ok(ids.includes(want), want);
  assert.ok(!ids.includes("no-date"));
  assert.match(bad.find((f) => f.id === "slow-pay")!.quote!, /ninety/);
  assert.match(replyToAgreement(bad), /whether or not the Agency has been paid/);
  assert.deepEqual(
    readAgreement(
      "1. The Freelancer will deliver two reels with two rounds of revisions. 2. The fee of Rs. 35,000 is payable 50% in advance and 50% within 15 days of invoice. 3. All intellectual property transfers to the Client upon full payment. 4. Late payments carry interest of 1.5% per month. 5. Governed by the laws of India, courts at Pune. Work is non-exclusive.",
    ),
    [],
  );
  assert.deepEqual(readAgreement("Hello"), []);
  const slow = readAgreement(
    "The fee of Rs. 35,000 shall be paid within 60 days of the invoice date. No advance.",
  );
  assert.match(slow.find((f) => f.id === "slow-pay")!.quote!, /^The fee of Rs 35,000/);
});

test("short saved terms are checked with the same clauses", () => {
  assert.equal(longWait("Payment in 90 days"), 90);
  assert.equal(longWait("Payment in 30 days"), null);
  assert.deepEqual(clausesIn("50% advance, rest in 15 days"), []);
});

test("Ivo answers a quoted client message, and leaves other requests alone", () => {
  assert.match(
    answerClientMessage("My client said they will deduct TDS, what should I reply?")!,
    /TDS certificate/,
  );
  assert.match(answerClientMessage("What do I reply? “Our budget is fixed at 15k”")!, /smaller scope/);
  for (const text of [
    "Show my invoices",
    "Create an invoice for Asha for 20000",
    "What is TDS?",
    "Remind clients who have not paid",
  ])
    assert.equal(answerClientMessage(text), null, text);
});
