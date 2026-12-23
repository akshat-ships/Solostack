import assert from "node:assert/strict";
import test from "node:test";
import { STAGES, nextStage } from "./stages";
import { PROJECT_STATUSES } from "./status";

test("every working status belongs to exactly one stage", () => {
  const apart = ["on_hold", "cancelled", "archived"];
  for (const status of PROJECT_STATUSES) {
    const count = STAGES.filter((stage) => stage.statuses.includes(status)).length;
    assert.equal(count, apart.includes(status) ? 0 : 1, status);
  }
});

test("a job moves one stage at a time and stops once delivered", () => {
  assert.equal(nextStage("lead")?.title, "Making");
  assert.equal(nextStage("review")?.title, "Delivered");
  assert.equal(nextStage("paid"), undefined);
  assert.equal(nextStage("on_hold"), undefined);
});
