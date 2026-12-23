import test from "node:test";
import assert from "node:assert/strict";
import { initial, on } from "../../app/deal-preview/sample";
import { replay } from "../deals/model";
import { workQueue } from "../deals/recovery";
import { selectedView } from "../deals/navigation";
import { dealHref, homeCases } from "./cases";

test("home counts each open rupee once and never treats an offer as money owed", () => {
  const home = homeCases(workQueue(initial.map(replay), on), on);
  const { move, working, waiting } = home.totals;
  assert.equal(move + working + waiting, home.total);
  assert.deepEqual([home.offers.length, home.revisions.length], [1, 1]);
  assert.ok(home.move.every((c) => !home.offers.some((o) => o.id === c.id)));
});

test("an empty workspace has no cases, so Home can show the first-day screen", () => {
  const home = homeCases([], on);
  assert.equal(home.tracked, 0);
  assert.equal(home.total, 0);
  assert.deepEqual(home.week, []);
});

test("a link from Home opens the case itself, not the board", () => {
  const home = homeCases(workQueue(initial.map(replay), on), on);
  const id = home.move[0].id;
  const hash = new URL(dealHref("collectant", id), "https://example.com").hash;
  assert.equal(selectedView(hash, initial, false, true), id);
});
