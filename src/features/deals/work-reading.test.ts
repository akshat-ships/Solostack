import { test } from "node:test";
import assert from "node:assert/strict";
import { answerSchema, checkAnswer, questions, readHere } from "./work-reading";

const check = (answer: unknown, text: string, pictures = false) =>
  checkAnswer(answerSchema.parse(answer), text, pictures);

// Situations creators described in interviews, with made-up names and amounts.
const agency = `Nova Talent: Reel is live, thanks! Fee is 35k for the reel and story, payment 45 days after posting.
Me: Great. It went live on 3 October 2026.
Nova Talent: We will talk to the brand and get back.
Me: Any update? It's been months.`;

test("a stalled agency chat becomes one card, and the due date is worked out here", () => {
  const r = check(
    {
      payers: [{ value: "Nova Talent", quote: "Nova Talent: Reel is live" }],
      amounts: [
        { value: 35000, currency: "INR", role: "total", quote: "Fee is 35k for the reel and story" },
      ],
      work: { value: "One reel and one story", quote: "35k for the reel and story" },
      due: null,
      terms: { days: 45, after: "posting", quote: "payment 45 days after posting" },
      started: { date: "2026-10-03", quote: "went live on 3 October 2026" },
      status: { value: "agency_dependency", quote: "We will talk to the brand and get back" },
    },
    agency,
  );
  assert.equal(r.found.payer?.[0].value, "Nova Talent");
  assert.equal(r.found.amount?.[0].value, "35000");
  assert.equal(r.found.due?.[0].value, "2026-11-17");
  assert.equal(r.found.blocker?.[0].value, "agency_dependency");
  assert.deepEqual(questions(r.found), []);
});

test("anything the client didn't say is dropped", () => {
  const r = check(
    {
      payers: [{ value: "Kite Foods", quote: "Kite Foods will pay" }],
      amounts: [
        { value: 50000, role: "owed", quote: "Fee is 35k for the reel and story" },
        { value: 20000, role: "owed", quote: "we owe you 20,000" },
      ],
      due: { date: "2026-12-01", quote: "went live on 3 October 2026" },
      status: { value: "paid_in_full", quote: "Any update?" },
    },
    agency,
  );
  assert.deepEqual(r.found, {});
});

test("a name needs to be in the chat, not only beside a real quote", () => {
  const r = check({ payers: [{ value: "Kite Foods", quote: "We will talk to the brand" }] }, agency);
  assert.equal(r.found.payer, undefined);
});

test("part payments are subtracted here and unclear ones are asked", () => {
  const text = "Total was ₹35,000. We paid ₹20,000 last week.";
  const amounts = [
    { value: 35000, role: "total", quote: "Total was ₹35,000" },
    { value: 20000, role: "paid", quote: "We paid ₹20,000 last week" },
  ];
  const r = check({ amounts }, text);
  assert.equal(r.found.amount?.length, 1);
  assert.equal(r.found.amount?.[0].value, "15000");
  assert.match(r.found.amount?.[0].how ?? "", /35,000 less .*20,000/);

  const unclear = check({ amounts: [{ ...amounts[0], role: "owed" }, amounts[1]] }, text);
  assert.deepEqual(
    unclear.found.amount?.map((a) => a.value),
    ["15000", "35000"],
  );
  assert.ok(questions(unclear.found).includes("amount"));

  const onlyPaid = check({ amounts: [amounts[1]] }, text);
  assert.equal(onlyPaid.found.amount, undefined);
  assert.equal(onlyPaid.notes.length, 1);
});

test("two possible amounts or payers become a question", () => {
  const text = "Orchid Media and Kite Foods: 10,000 for the reel or 12,500 with the short";
  const r = check(
    {
      payers: [
        { value: "Orchid Media", quote: "Orchid Media and Kite Foods" },
        { value: "Kite Foods", quote: "Orchid Media and Kite Foods" },
      ],
      amounts: [
        { value: 10000, role: "total", quote: "10,000 for the reel" },
        { value: 12500, role: "total", quote: "12,500 with the short" },
      ],
    },
    text,
  );
  assert.equal(r.found.payer?.length, 2);
  assert.equal(r.found.amount?.length, 2);
  assert.deepEqual(questions(r.found), ["payer", "amount", "scope"]);
});

test("Indian ways of writing money match, and other currencies don't pass as rupees", () => {
  const one = (value: number, quote: string, currency?: string) =>
    check({ amounts: [{ value, role: "owed", quote, currency }] }, quote);
  assert.equal(one(150000, "1.5 lakh pending hai").found.amount?.[0].value, "150000");
  assert.equal(one(10000, "10 hazar baaki hai").found.amount?.[0].value, "10000");
  assert.equal(one(35000, "Rs. 35,000/- is due").found.amount?.[0].value, "35000");
  const usd = one(500, "$500 is due", "USD");
  assert.equal(usd.found.amount, undefined);
  assert.equal(usd.notes.length, 1);
});

test("a due date needs its day and month in the quote", () => {
  const due = (date: string, quote: string) =>
    check({ due: { date, quote } }, quote).found.due?.[0].value;
  assert.equal(due("2026-12-12", "will pay by 12 Dec"), "2026-12-12");
  assert.equal(due("2026-12-12", "due 12/12/2026"), "2026-12-12");
  assert.equal(due("2026-12-18", "will pay by Friday"), undefined);
  assert.equal(due("2026-02-30", "by 30 Feb"), undefined);
});

test("terms without a start date are shown, not turned into a date", () => {
  const text = "Payment is 60 days after invoice";
  const r = check({ terms: { days: 60, after: "invoice", quote: text } }, text);
  assert.equal(r.found.due, undefined);
  assert.match(r.notes[0], /60 days after invoice/);
});

test("facts from pictures are kept with their words, because there is no text to compare", () => {
  const r = check({ payers: [{ value: "Nova Talent", quote: "Nova Talent" }] }, "", true);
  assert.equal(r.found.payer?.[0].value, "Nova Talent");
  assert.equal(check({ payers: [{ value: "Nova Talent" }] }, "", true).found.payer, undefined);
});

test("the reading on this device fills the same card", () => {
  const r = readHere("Aster House: Yes, the ₹35,000 for two reels is with approvals.");
  assert.equal(r.found.payer?.[0].value, "Aster House");
  assert.equal(r.found.amount?.[0].value, "35000");
  assert.equal(r.found.blocker?.[0].value, "approval_pending");
  assert.deepEqual(questions(r.found), []);
});
