import { test } from "node:test";
import assert from "node:assert/strict";
import { initial } from "../../app/deal-preview/sample";
import { replay } from "./model";
import { selectedView, dealHash, dealTool } from "./navigation";

test("deal navigation restores only records in the loaded workspace", () => {
  const id = crypto.randomUUID();
  const records = [{ id }];
  for (const view of [id, "repeat:" + id, "new", "import", ""]) {
    assert.equal(selectedView(dealHash(view), records, false, true), view);
  }
  assert.equal(selectedView(dealHash(id), [], false, true), "");
  assert.equal(selectedView("#deal/" + id + "?query", records, false, true), "");
  assert.equal(selectedView("#import", records, false, false), "");
  assert.equal(selectedView("", records, true, true), "linked");
  assert.equal(selectedView(dealHash(id), records, true, true), id);
  assert.equal(selectedView("#deal/new", records, false, true), "");
});

test("product sections round-trip without unlocking restricted imports or foreign deals", () => {
  for (const view of [
    "cases",
    "today",
    "waiting",
    "settled",
    "terms",
    "outcomes",
    "limits",
    "products",
    "rates",
    "watch",
  ])
    assert.equal(selectedView(dealHash(view), [], false, false), view);
  assert.equal(selectedView("#cases/foreign", [], false, false), "");
  assert.equal(selectedView("#import", [], false, false), "");
});

test("revisions and tracked balances take priority over the starting workspace", () => {
  const offer = { confirmed: false };
  const draft = {
    type: "compare" as const,
    source: "Email",
    offer: { fee: 3500000, scope: "Two reels", terms: "", usage: "" },
  };
  assert.equal(dealTool("negotiator", offer), "negotiator");
  assert.equal(dealTool("reviewer", offer), "reviewer");
  assert.equal(dealTool("negotiator", { ...offer, draft }), "reviewer");
  assert.equal(dealTool("negotiator", { ...offer, draft }, true), "negotiator");
  assert.equal(dealTool("reviewer", { ...offer, draft }, true), "reviewer");
  assert.equal(dealTool("negotiator", { confirmed: true }), "collectant");
  const tracked = replay(initial.find((row) => row.id === "winter")!);
  assert.equal(dealTool("reviewer", tracked), "collectant");
});
