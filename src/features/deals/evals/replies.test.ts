import assert from "node:assert/strict";
import { test } from "node:test";
import { checkReading, daysNamed, freshText, readByRules, readReply } from "../reply-reading";
import { practice, RECEIVED, unseen } from "./replies";
import { scoreReplies } from "./score";

const plus = (date: string, days: number) => {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

test("the replies are all different, and none is in both sets", () => {
  const all = [...practice, ...unseen].map((c) => c.text);
  assert.equal(new Set(all).size, all.length);
});

test("without AI, the practice replies are read right and nothing dangerous is misread", async () => {
  const { graded, right, damage } = await scoreReplies(practice);
  assert.equal(
    damage,
    0,
    JSON.stringify(graded.filter((g) => g.damage.length).map((g) => [g.c.text, g.damage])),
  );
  assert.ok(right >= 0.95, "right " + right);
});

test("a promised day is right on every day of the year", () => {
  let checked = 0;
  for (let i = 0; i < 366; i++) {
    const today = plus("2026-12-25", i);
    for (const ahead of [1, 3, 6, 11, 25]) {
      const on = plus(today, ahead);
      const [y, m, d] = on.split("-").map(Number);
      const name = months[m - 1];
      const phrases = [
        `Will pay on ${d} ${name}`,
        `Payment will be done by ${name} ${d}, ${y}`,
        `We will release it on ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`,
        `${d} ${name} tak kar denge`,
        `Will transfer in ${ahead} days`,
        ...(ahead <= 6 ? [`Will clear it on ${names[new Date(on + "T00:00:00Z").getUTCDay()]}`] : []),
        ...(ahead === 1 ? ["Will transfer tomorrow", "Kal kar denge"] : []),
      ];
      for (const text of phrases) {
        assert.equal(readByRules(text, today).date, on, `${text} (on ${today})`);
        checked++;
      }
    }
  }
  assert.ok(checked > 9000);
});

test("a day from an earlier message, or from our own, is never taken as theirs", () => {
  const text =
    "Will check\n\nOn Thu, 24 Dec 2026 at 10:02, Collectant wrote:\n> Will you pay by 30 Dec 2026?";
  assert.equal(freshText(text), "Will check");
  assert.deepEqual(readByRules(text, RECEIVED).kinds, ["vague"]);
  assert.deepEqual(daysNamed("next week", RECEIVED), []);
});

test("nothing the AI makes up gets through", async () => {
  const lies = (over: object) =>
    readReply(async () => ({ kinds: ["promise"], ...over }), "Will check with accounts", RECEIVED);
  assert.deepEqual((await lies({ date: "2026-12-30" })).kinds, ["vague"]);
  const made = await lies({
    kinds: ["wrong_person"],
    contact_email: "someone@else.example",
    amount_rupees: 5000,
  });
  assert.equal(made.contact, null);
  assert.equal(made.amount, null);
  // A broken answer, or none, falls back to the fixed rules.
  assert.equal((await readReply(async () => null, "Will pay on 30 Dec", RECEIVED)).date, "2026-12-30");
  assert.equal(
    (await readReply(async () => ({ kinds: ["paid"] }), "Stop emailing me", RECEIVED)).kinds[0],
    "stop",
  );
});

test("a plain stop or no is kept even when the AI misses it", async () => {
  const read = await readReply(
    async () => ({ kinds: ["vague"] }),
    "Please stop contacting us. We will not pay.",
    RECEIVED,
  );
  assert.ok(read.kinds.includes("stop") && read.kinds.includes("refusal"));
});

test("a promise too far away or already past is not a promise", () => {
  const base = {
    kinds: ["promise" as const],
    amount: null,
    contact: null,
    papers: [],
    by: "ai" as const,
  };
  assert.equal(
    checkReading({ ...base, date: "2027-06-01" }, "Will pay on 1 June 2027", RECEIVED).date,
    null,
  );
  assert.equal(checkReading({ ...base, date: "2026-12-01" }, "Paid on 1 Dec 2026", RECEIVED).date, null);
});

test("a second look at a vague reply needs their own words, and never overrules a clear one", async () => {
  const ai =
    (reason: string, quote: string, first = "vague") =>
    async (system: string) =>
      system.includes("sounds vague")
        ? { reason, quote }
        : system.includes('"found"')
          ? { found: [] }
          : { kinds: [first] };
  const text = "Sorry yaar, transfer wapas aa gaya bank se, old account tha shayad, dekhte hain";
  const back = await readReply(ai("bank_sent_it_back", "transfer wapas aa gaya"), text, RECEIVED);
  assert.equal(back.kinds[0], "papers");
  assert.ok(back.papers.includes("correct bank details"));
  // Words that aren't there, an unknown answer, or no answer at all change nothing.
  const slow = "We are a bit slow this week, everybody is travelling, so please give us time";
  for (const [reason, quote] of [
    ["short_of_money", "we have no money left"],
    ["something_else", "a bit slow this week"],
    ["none", ""],
  ])
    assert.equal((await readReply(ai(reason, quote), slow, RECEIVED)).kinds[0], "vague", reason);
  // Their own accounts team is not an outside customer, and a brand that has paid isn't one either.
  for (const said of [
    "It is waiting on our accounts team, they are closing the books for the month",
    "The brand paid us last week so we are now processing all of the creator payments",
  ])
    assert.notEqual(
      (await readReply(ai("customer_has_not_paid_them", said), said, RECEIVED)).kinds[0],
      "agency",
    );
  const stop = "Stop emailing me about this, my client has not paid me either";
  const kept = await readReply(ai("customer_has_not_paid_them", stop), stop, RECEIVED);
  assert.equal(kept.kinds[0], "stop");
});
