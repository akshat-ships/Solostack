import assert from "node:assert/strict";
import { test } from "node:test";
import { stageSheet, sampleSheet, sheetHeader, validateBatch } from "./import";
import { replay } from "./model";

const today = "2026-12-20";
const ready = stageSheet(sampleSheet, []).rows.filter((r) => r.change);
const batch = ready.map((row) => ({
  id: crypto.randomUUID(),
  entries: [{ on: today, change: row.change! }],
}));
test("stage CSV and tab-separated balances, retain unknown dates, reject vague dates", () => {
  const staged = stageSheet(sampleSheet, []);
  assert.equal(staged.rows.length, 3);
  assert.equal(ready.length, 2);
  assert.equal(ready[0].change?.offer.fee, 3500000);
  assert.equal(ready[1].change?.opening?.due, null);
  assert.match(staged.rows[2].issue!, /YYYY/);
  const pasted =
    "Client\tInvoice no.\tAmount due\tScope\tSource\tCurrency\r\nAcme, Ltd\tA18\t1,25,000.25\tSite\tChat\tINR";
  const row = stageSheet(pasted, []).rows[0];
  assert.equal(row.change?.offer.fee, 12500025);
  assert.equal(row.change?.payer, "Acme, Ltd");
  assert.match(stageSheet(pasted.replace("INR", "USD"), []).rows[0].issue!, /INR/);
});
test("ambiguous imports cannot create duplicate deals, invoice matches or silent extra columns", () => {
  const repeated = sampleSheet + "\n kite   media ,CAPTIONS,2000,Work,,Chat";
  const preview = stageSheet(repeated, [], [" hs-18 "]);
  assert.equal(preview.rows.filter((r) => r.change).length, 0);
  assert.match(preview.rows[0].issue!, /Invoices you sent/);
  assert.match(preview.rows[1].issue!, /Repeated/);
  assert.match(
    stageSheet(sampleSheet, [{ name: "captions", payer: "Kite Media" }]).rows[1].issue!,
    /Already/,
  );
  for (const header of [
    sheetHeader + ",Notes",
    sheetHeader.replace("Outstanding INR", "Total"),
    sheetHeader.replace("Source", "Payer"),
  ])
    assert.ok(stageSheet(header + "\na,b,2,c,,d", []).error);
  for (const record of [
    '"Studio,Name,500,Copy,,Chat',
    "Studio,Name,5,000,Copy,,Chat",
    "Studio,Name,=3000,Copy,,Chat",
    "Studio,Name,0,Copy,,Chat",
    "Studio,Name,USD 500,Copy,,Chat",
  ])
    assert.ok(stageSheet(sheetHeader + "\n" + record, []).rows[0].issue);
  assert.ok(stageSheet(sheetHeader + "\na,b,3,c,,d".repeat(51), []).error);
});
test("batch revalidation only permits unique same-day external openings", () => {
  const stored = validateBatch(batch, today).map(replay);
  assert.equal(stored[1].recovery?.contact, "unknown");
  assert.throws(() => validateBatch(batch, "2026-12-21"));
  assert.throws(() => validateBatch([...batch, { ...batch[0], id: crypto.randomUUID() }], today));
  assert.throws(() => validateBatch([], today));
  assert.throws(() =>
    validateBatch([{ ...batch[0], entries: [...batch[0].entries, ...batch[0].entries] }], today),
  );
  assert.throws(() =>
    validateBatch(
      [{ ...batch[0], entries: [{ on: today, change: { ...ready[0].change, opening: undefined } }] }],
      today,
    ),
  );
});
