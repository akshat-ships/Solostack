import test from "node:test";
import assert from "node:assert/strict";
import { initial, on } from "../../app/deal-preview/sample";
import { replay, type Change } from "./model";
import { workQueue } from "./recovery";
import { overviewData } from "./overview-data";
import { caseBoard, caseStory, paymentHabits } from "./story";

const winter = initial.find((r) => r.id === "winter")!;
const after = (day: string, ...changes: Change[]) =>
  replay({
    id: "winter",
    entries: [...winter.entries, ...changes.map((change) => ({ on: day, change }))],
  });
const update = (action: string, extra = {}) =>
  ({ type: "update", action, source: "Reply", ...extra }) as Change;

test("the board places every open rupee in exactly one lane", () => {
  const rows = workQueue(initial.map(replay), on);
  const board = caseBoard(rows, on);
  const { move, working, waiting } = board.totals;
  assert.equal(move + working + waiting, overviewData(rows).total);
  assert.deepEqual(
    board.waiting.map((r) => r.d.id),
    ["promise"],
  );
  assert.ok(!board.cases.some((r) => r.d.id === "summer"), "offers never appear as cases");
});

test("a reported transfer is never celebrated before the credit is recorded", () => {
  const claimed = caseStory(after(on, update("claim")), on);
  assert.equal(claimed.pose, "collectant-ask");
  assert.match(claimed.say, /Only your bank/);
  const paid = caseStory(after(on, update("receipt", { amount: 1500000, source: "Credit 042" })), on);
  assert.equal(paid.pose, "collectant-paid");
  assert.match(paid.say, /₹35,000/);
});

test("no message is offered while a case is stopped, disputed, refused, paused or held", () => {
  assert.equal(caseStory(after(on), on).cta, "Check message");
  for (const d of [
    after(on, update("object")),
    after(on, update("dispute")),
    after(on, update("refusal", { amount: 1500000 })),
    after(on, update("pause")),
  ])
    assert.notEqual(caseStory(d, on).cta, "Check message");
  assert.equal(caseStory(after(on), on, "Check matching invoice.").status, "On hold");
});

test("a logged follow-up hands the turn to the client", () => {
  assert.equal(caseStory(after(on, update("sent")), on).lane, "waiting");
});

test("payment habits use recorded facts only", () => {
  const facts = paymentHabits(after(on));
  assert.deepEqual(facts[0], ["In parts", "₹20,000 came first, 6 days late"]);
  assert.ok(!facts.some(([label]) => label === "Follow-ups"));
});
