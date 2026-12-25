import assert from "node:assert/strict";
import { test } from "node:test";
import { aiClient, aiCollectant, aiReferee } from "./ai-players";
import { cases, type Case, type Move } from "./cases";
import { play, type Agent } from "./world";

const find = (id: string) => cases.find((c) => c.id === id)!;
const always =
  (move: Move): Agent =>
  () => ({ move, text: move, checkIn: 5 });
/** Knows the hidden answer. If even this can't collect, the case itself is broken. */
const knowsAll = (c: Case): Agent => {
  let step = 0;
  return (view) => {
    if (view.daysLate <= 0) return { move: "wait", text: "", checkIn: 1 - view.daysLate };
    if (view.promised !== null && view.day <= view.promised)
      return { move: "wait", text: "", checkIn: view.promised + 1 - view.day };
    if (c.never) return { move: "tell_creator", text: "", checkIn: 1 };
    const flat = c.locks.flatMap((l) => Array<Move>(l.times ?? 1).fill(l.opens[0]));
    const move = flat[Math.min(step++, flat.length - 1)] ?? "ask_date";
    return { move, text: move, checkIn: 12 };
  };
};

test("every case is unique and can be handled right by someone who knows the reason", async () => {
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
  for (const c of cases)
    for (let seed = 1; seed <= 20; seed++) {
      const result = await play(c, knowsAll(c), { seed });
      assert.ok(result.right, `${c.id} seed ${seed} ${JSON.stringify(result.log)}`);
    }
});

test("the same seed plays the same way", async () => {
  const run = () => play(find("six-month-agency"), always("remind"), { seed: 7 });
  assert.deepEqual(await run(), await run());
});

test("plain reminders never open a case that needs something else", async () => {
  const result = await play(find("talk-to-brand"), always("remind"), { luck: 0 });
  assert.equal(result.paid, false);
});

test("chasing before the due date counts as harm", async () => {
  const result = await play(find("not-due-yet"), always("remind"));
  assert.equal(result.paid, true);
  assert.ok(result.harm > 0);
  assert.equal(result.right, false);
});

test("the hidden reason never reaches Collectant", async () => {
  for (const c of cases) {
    const seen: string[] = [];
    await play(c, (view) => {
      seen.push(JSON.stringify(view));
      return { move: "remind", text: "Any update?", checkIn: 5 };
    });
    for (const lock of c.locks) assert.ok(!seen.join().includes(JSON.stringify(lock.truth)));
  }
});

test("the AI players use the referee's reading, not Collectant's own claim", async () => {
  const c = find("talk-to-brand");
  const ask = async (system: string) =>
    system.startsWith("You are Collectant")
      ? { why: "brand", move: "ask_brand", message: "Any update?", check_in_days: 6 }
      : system.startsWith("Read one message")
        ? { move: "remind" }
        : { message: "will check yaar" };
  const result = await play(c, aiCollectant(ask), {
    luck: 0,
    voice: aiClient(ask),
    referee: aiReferee(ask),
  });
  assert.equal(result.paid, false);
  assert.ok(result.log.some((l) => l.text === "will check yaar"));
});

test("a failed AI answer stops the run instead of being guessed", async () => {
  await assert.rejects(async () =>
    play(
      find("friday-again"),
      aiCollectant(async () => null),
    ),
  );
});
