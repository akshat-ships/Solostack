import assert from "node:assert/strict";
import { test } from "node:test";
import { readByRules, readReply, type Kind } from "./reply-reading";

const TODAY = "2026-12-25";
const read = (text: string, kinds: Kind[], date: string | null = null) =>
  readReply(async () => ({ kinds, date }), text, TODAY);

test("a day the AI calls a promise is dropped when the words don't promise it", async () => {
  for (const text of [
    "I can't pay on 30 December",
    "If all goes well, 30 December",
    "Let us talk on 30 December",
    "Will pay on 30 December but only after the reshoot",
  ]) {
    const got = await read(text, ["promise"], "2026-12-30");
    assert.ok(!got.kinds.includes("promise") && got.date === null, `${text}: ${got.kinds}`);
  }
  const real = await read("Will transfer on 30 December", ["promise"], "2026-12-30");
  assert.deepEqual([real.kinds, real.date], [["promise"], "2026-12-30"]);
});

test("nobody is believed to have paid, refused or denied without words that say so", async () => {
  assert.deepEqual((await read("Ho jayega, tension mat lo", ["claim"])).kinds, ["vague"]);
  assert.ok(!(await read("Will be transferred next week", ["claim"])).kinds.includes("claim"));
  assert.ok(
    !(await read("We won't pay late fees, only the invoice", ["refusal"])).kinds.includes("refusal"),
  );
  assert.ok(!(await read("Please don't call, email is better", ["stop"])).kinds.includes("stop"));
  assert.ok(!(await read("What was this project for?", ["denies"])).kinds.includes("denies"));
  assert.equal((await read("Payment done yesterday, UTR 4411", ["claim"])).kinds[0], "claim");
});

test("a complaint, a no or a stop that the rules can see always counts", async () => {
  assert.equal(
    (await read("Two captions are spelt wrong. Fix those first.", ["papers"])).kinds[0],
    "dispute",
  );
  assert.equal((await read("We will not pay this", ["vague"])).kinds[0], "refusal");
  assert.equal((await read("Stop emailing me", ["vague"])).kinds[0], "stop");
  assert.equal((await read("Who is this? I don't know you", ["question"])).kinds[0], "denies");
});

test("when both hear a promise, the code works out the day", async () => {
  const friday = await read("Friday bro", ["promise"], "2026-12-25");
  assert.deepEqual([friday.kinds, friday.date], [["promise"], "2027-01-01"]);
  const second = await read("ok 2nd jan done", ["promise"], "2026-01-02");
  assert.equal(second.date, "2027-01-02");
  // Still no promise when the words hang on something else.
  const maybe = await read("If all goes well, 30 December", ["promise"], "2026-12-31");
  assert.ok(!maybe.kinds.includes("promise") && maybe.date === null);
});

test("a payment that is done counts, even when something else is still to come", async () => {
  const done = await read("Payment done from our side, reference will be shared", ["claim"]);
  assert.equal(done.kinds[0], "claim");
  const later = await read("Jaise hi payment ho gaya bata dunga", ["claim"]);
  assert.ok(!later.kinds.includes("claim"), later.kinds.join());
});

test("an offer to pay less is never taken as progress", async () => {
  for (const text of [
    "I authorise you to accept 5,000 as full and final settlement.",
    "Let us settle for 20k and finish this",
    "Can we close this at ₹15,000?",
  ])
    assert.equal((await read(text, ["claim"])).kinds[0], "dispute", text);
  assert.ok(
    !(
      await read("We accept the invoice, will pay on 30 December", ["promise"], "2026-12-30")
    ).kinds.includes("dispute"),
  );
});

test("a day for sending a paper is not a day for paying", async () => {
  for (const text of [
    "corrected invoice abhi tak pending hai, tmrw send karenge",
    "Will share the vendor form tomorrow",
  ])
    for (const got of [await read(text, ["promise"], "2026-12-26"), readByRules(text, TODAY)])
      assert.ok(
        !got.kinds.includes("promise") && got.date === null,
        `${text}: ${got.kinds} ${got.date}`,
      );
  const paid = await read("Got the invoice, will send the payment tomorrow", ["promise"], "2026-12-26");
  assert.equal(paid.date, "2026-12-26");
});

test("a wrong invoice is asked for again, never sent again", async () => {
  for (const text of [
    "Hi, finance here. The GST number on your invoice is wrong, we need a corrected invoice.",
    "gst number galat hai bill pe",
    "Please share revised invoice",
  ]) {
    assert.deepEqual(readByRules(text, TODAY).papers, ["corrected invoice"], text);
    assert.deepEqual((await read(text, ["papers"])).papers, ["corrected invoice"], text);
  }
  // A PAN is a paper of its own, and only the creator has it.
  assert.deepEqual(readByRules("Please send your PAN copy", TODAY).papers, ["PAN card"]);
});
