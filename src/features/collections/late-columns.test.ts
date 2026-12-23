import assert from "node:assert/strict";
import test from "node:test";
import type { OpenInvoice } from "./ageing";
import { lateColumns } from "./late-columns";

const due = (dueDate: string, outstanding = 100) => ({ dueDate, outstanding }) as OpenInvoice;

test("each late invoice lands in one column, and due or settled ones in none", () => {
  const list = ["2026-12-23", "2026-12-22", "2026-12-16", "2026-12-15", "2026-12-09", "2026-12-08"];
  const columns = lateColumns([...list.map((d) => due(d)), due("2026-11-01", 0)], "2026-12-23");
  assert.deepEqual(
    columns.map((c) => c.items.map((i) => i.days)),
    [[7, 1], [14, 8], [15]],
  );
});
