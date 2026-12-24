import { test } from "node:test";
import assert from "node:assert/strict";
import { collectantWork, negotiatorWork, reviewerWork } from "./agent-work";
import { replay } from "./model";
import { initial, on } from "../../app/deal-preview/sample";

const deal = (id: string) => replay(initial.find((r) => r.id === id)!);
const titles = (steps: { title: string }[]) => steps.map((s) => s.title);

test("Collectant only reports what the record shows", () => {
  const ready = collectantWork(deal("winter"), on);
  assert.ok(titles(ready).includes("Wrote one follow-up"));
  assert.match(ready[0].detail!, /₹20,000 of ₹35,000/);
  const claimed = collectantWork(deal("studio"), on);
  assert.ok(titles(claimed).includes("Is the money in your bank?"));
  assert.ok(!titles(claimed).includes("Wrote one follow-up"));
  const disputed = collectantWork(deal("disputed"), on);
  assert.equal(disputed.at(-1)!.state, "hold");
  assert.ok(!titles(collectantWork(deal("winter"), on, "On hold.")).includes("Wrote one follow-up"));
});

test("a reply is only claimed once there is one", () => {
  const offer = deal("summer");
  assert.equal(negotiatorWork(offer).at(-1)!.state, "need");
  assert.ok(titles(negotiatorWork(offer, 4000000)).includes("Wrote your reply"));
  assert.ok(!titles(negotiatorWork(offer, 4000000, false)).includes("Wrote your reply"));
  assert.ok(titles(reviewerWork(offer)).includes("Compared them line by line"));
  assert.equal(reviewerWork(offer, false).at(-1)!.detail, undefined);
});
