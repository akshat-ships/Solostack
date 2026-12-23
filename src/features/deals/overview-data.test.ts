import test from "node:test";
import assert from "node:assert/strict";
import { initial, on } from "../../app/deal-preview/sample";
import { replay, type RecordSet } from "./model";
import { workQueue } from "./recovery";
import { overviewData } from "./overview-data";
const summary = (records: RecordSet[], day = on) => overviewData(workQueue(records.map(replay), day));
test("overview excludes offers, keeps claims and refusals open, and advances the review queue without inventing payments", () => {
  const data = summary(initial);
  assert.equal(data.tracked.length, 6);
  assert.equal(data.open.length, 5);
  assert.equal(data.today.length, 4);
  assert.equal(data.upcoming[0].review, "2026-12-22");
  assert.equal(data.received, 3800000);
  assert.equal(data.total, 10680000);
  assert.equal(data.pastDue, data.total);
  assert.ok(data.today.find((r) => r.d.id === "refusal"));
  assert.equal(data.today[0].d.id, "studio");
  const later = summary(initial, "2026-12-22");
  assert.equal(later.today.length, 5);
  assert.equal(later.received, data.received);
});
test("an undated external balance can be recorded without inflating overdue or cash", () => {
  const sample: RecordSet = {
    id: "undated",
    entries: [
      {
        on,
        change: {
          type: "start",
          name: "Edit",
          payer: "Sample",
          source: "Chat",
          opening: { due: null, blocker: "unknown" },
          offer: { fee: 3500000, scope: "One reel", usage: "", terms: "" },
        },
      },
    ],
  };
  const data = summary([sample]);
  assert.equal(data.total, 3500000);
  assert.equal(data.pastDue, 0);
  assert.equal(data.received, 0);
});
