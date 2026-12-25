import assert from "node:assert/strict";
import { test } from "node:test";
import { readReply, type Kind } from "./reply-reading";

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
