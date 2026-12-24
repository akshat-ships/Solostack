import { overviewData } from "./overview-data";
import { test } from "node:test";
import assert from "node:assert/strict";
import { caseBrief, progress, workQueue } from "./recovery";
import { dealTask, replay, validateNewAction, type Change, type Entry } from "./model";
import { nativeOverview } from "./native";
import { initial, on } from "../../app/deal-preview/sample";

const samples = initial.map(replay);
const get = (id: string) => samples.find((d) => d.id === id)!;
const update = (action: Extract<Change, { type: "update" }>["action"], amount?: number): Entry => ({
  on,
  change: { type: "update", action, amount, source: "Statement from payer" },
});
const revise = (id: string, ...updates: Entry[]) =>
  replay({ id, entries: [...get(id).entries, ...updates] });

test("a challenge against part of a fee implies no acceptance of the remainder", () => {
  const d = get("disputed");
  assert.equal(progress(d)?.open, 5000000);
  assert.equal(d.disputedPart?.amount, 500000);
  assert.equal(d.disputedPart?.accepted, undefined);
  assert.match(caseBrief(d, on, false), /No separate acceptance/);
  assert.throws(() => revise("disputed", update("accepted", 4500001)));
  const confirmed = revise("disputed", update("accepted", 4500000));
  assert.equal(confirmed.disputedPart?.accepted?.amount, 4500000);
  assert.equal(progress(confirmed)?.received, 0);
  assert.equal(dealTask(confirmed, on).kind, "review");
  const paid = revise("disputed", update("accepted", 4500000), update("receipt", 2000000));
  assert.equal(!!paid.disputedPart?.needsAllocation, true);
  assert.equal(progress(paid)?.open, 3000000);
  assert.throws(() => revise("disputed", update("receipt", 1000000), update("accepted", 1000000)));
});

test("a timer can bring back a review but never an unchanged follow-up", () => {
  const sent = update("sent");
  const d = revise("winter", sent);
  assert.equal(dealTask(d, on).kind, "wait");
  assert.equal(dealTask(d, "2026-12-24").kind, "review");
  assert.throws(() => validateNewAction(d, { ...sent, on: "2026-12-24" }), /new payment fact/);
  const changed = revise("winter", sent, {
    on: "2026-12-23",
    change: { type: "update", action: "blocker", blocker: "missing_document", source: "PO missing" },
  });
  assert.equal(dealTask(changed, "2026-12-24").action, "resolve_document");
  const noChange = revise("winter", sent, {
    on: "2026-12-23",
    change: { type: "update", action: "blocker", blocker: "approval_pending", source: "Another note" },
  });
  assert.equal(dealTask(noChange, "2026-12-24").kind, "review");
});

test("queue prioritises claims, respects the promised day and separates offers from money", () => {
  const rows = workQueue(samples, on);
  assert.equal(rows[0].d.id, "studio");
  assert.equal(rows.filter((r) => r.queue === "Terms").length, 2);
  assert.equal(rows.find((r) => r.d.id === "promise")?.review, "2026-12-22");
  assert.equal(dealTask(get("promise"), "2026-12-21").kind, "wait");
  assert.equal(dealTask(get("promise"), "2026-12-22").action, "follow_up_commitment");
  assert.equal(
    rows.reduce((total, r) => total + r.open, 0),
    10680000,
  );
  assert.equal(progress(get("winter"))?.percent, "57.14%");
  assert.equal(progress(get("refusal"))?.received, 0);
});
test("private record omits source notes and credit identifiers by default and reflects corrected totals", () => {
  const d = revise("winter", {
    on,
    change: {
      type: "correct",
      target: 3,
      amount: 1250000,
      previous: 2000000,
      source: "Private correction note",
    },
  });
  assert.doesNotMatch(
    caseBrief(d, on, true),
    /Private correction note|Credit 041|Agency finance contact/,
  );
  assert.match(caseBrief(d, on, true), /₹22,500/);
  assert.match(caseBrief(d, on, true), /Contact restricted/);
  assert.match(caseBrief(d, on, true, true), /Credit 041/);
});
test("native cards preserve settlement deductions, exclude unsupported balances and flag possible overlap", () => {
  const row = {
    id: "sample",
    due_date: on,
    currency: "INR",
    invoice_number: "INV-12",
    total_amount: 35000,
    payment_amount: 20000,
    tds_applicable: true,
    tds_expected_amount: 3500,
    status: "partially_paid",
  };
  const result = nativeOverview(
    [
      row,
      { ...row, currency: "USD" },
      { ...row, status: "draft" },
      { ...row, status: "paid" },
      { ...row, payment_amount: 35000 },
    ],
    [" inv-12 "],
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].minor, 1150000);
  assert.equal(result[0].possibleOverlap, true);
});

test("undated work supports credits without ageing or contact, then uses the confirmed date", () => {
  const start: Entry = {
    on,
    change: {
      type: "start",
      offer: { fee: 500000, scope: "five captions", terms: "", usage: "" },
      payer: "Studio",
      name: "Holiday",
      source: "Chat",
      opening: { due: null, blocker: "unknown" },
    },
  };
  const run = (...more: Entry[]) =>
    replay({ id: "chat", entries: [start, update("authorize"), ...more] });
  const d = run();
  const later = "2027-04-20";
  assert.equal(dealTask(d, later).kind, "review");
  assert.equal(workQueue([d], later)[0].overdue, 0);
  assert.match(caseBrief(d, on, false), /Date unconfirmed/);
  assert.throws(() => run(update("sent")));
  assert.throws(() => run(update("authorize", 555)));
  assert.equal(dealTask(run(update("receipt", 500000)), on).kind, "closed");
  const dated: Entry = {
    on,
    change: { type: "update", action: "dateConfirmed", date: "2026-12-22", source: "Payer email" },
  };
  const revised = run(update("receipt", 250000), dated);
  assert.equal(progress(revised)?.open, 250000);
  assert.equal(dealTask(revised, on).kind, "wait");
  assert.equal(dealTask(revised, "2026-12-23").kind, "proposal");
  assert.throws(() => run(dated, dated));
  assert.equal(dealTask(run(update("object"), dated), later).kind, "review");
  assert.equal(dealTask(run(update("claim"), dated), later).action, "verify_claim");
});

import { quickUpdates } from "./plan";
import { calendarText } from "./schedule";
test("shortcuts follow evidence and payment holds, with claims still reviewable during a pause", () => {
  assert.deepEqual(quickUpdates(get("refusal"), on, false), ["delivery", "receipt"]);
  assert.deepEqual(quickUpdates(get("disputed"), on, false), ["accepted", "receipt"]);
  const paused = revise("studio", update("pause"));
  assert.equal(dealTask(paused, on).action, "verify_claim");
  assert.equal(workQueue([paused], on)[0].queue, "Today");
  assert.deepEqual(quickUpdates(paused, on, true), ["receipt", "clear"]);
  assert.throws(() => validateNewAction(paused, update("claim")));
  assert.equal(dealTask(revise("studio", update("pause"), update("clear")), on).kind, "wait");
});
test("calendar groups future reviews and leaves all payer details off the device export", () => {
  const rows = workQueue(samples, on);
  const text = calendarText(
    [...rows, ...rows, { queue: "Today", review: "2026-12-31" }],
    on,
    new Date("2026-12-20T03:00:00Z"),
  );
  assert.equal(text.match(/BEGIN:VEVENT/g)?.length, 1);
  assert.match(text, /DTSTART;VALUE=DATE:20261222\r\n/);
  assert.doesNotMatch(text, /Saffron|stills|12000|20261231|ATTENDEE|https:|[₹]/);
  assert.throws(() =>
    calendarText([{ queue: "Waiting", review: "2026-12-23\r\nURL:x" }], on, new Date()),
  );
});

import { connectionHold, referencedClients } from "./connections";
import { payerContext } from "./model";
test("client links carry identity and holds but never transfer permission", () => {
  const id = crypto.randomUUID();
  const first = get("winter").entries[0];
  if (first.change.type !== "start") throw Error();
  const record = { id: "linked", entries: [{ ...first, change: { ...first.change, clientId: id } }] };
  const d = replay(record);
  const client = { id, name: d.payer, paused: false, needsReview: false };
  assert.deepEqual(referencedClients([d, ...samples]), [id]);
  assert.equal(d.recovery?.contact, "unknown");
  assert.equal(connectionHold(d, [client]), null);
  for (const links of [
    [],
    [{ ...client, id: crypto.randomUUID() }],
    [{ ...client, paused: true }],
    [{ ...client, needsReview: true }],
    [{ ...client, name: "Renamed" }],
  ]) {
    assert.ok(connectionHold(d, links));
    assert.equal(workQueue([d], on, links)[0].title, "Review the linked client");
  }
  const prior = replay({ id: "prior", entries: [...record.entries, update("object")] });
  const renamed = { ...d, payer: "Renamed" };
  assert.equal(payerContext([prior, renamed], renamed).restricted, true);
  assert.equal(
    workQueue([prior, renamed], on, [{ ...client, name: "Renamed" }]).find((r) => r.d.id === d.id)
      ?.title,
    "Review the contact objection",
  );
});

import { outcomes, percent } from "./outcomes";
test("outcome windows only count mature cases, correct original credits and separate logged effort", () => {
  const report = outcomes(samples, on);
  assert.deepEqual(report.periods, [
    { days: 30, projects: 1, opening: 1800000, credited: 1200000 },
    { days: 90, projects: 1, opening: 1800000, credited: 1800000 },
  ]);
  assert.equal(report.followUps, 1);
  assert.equal(report.minutes, 4);
  assert.equal(report.checks, 1);
  assert.equal(report.refusals, 1);
  assert.equal(report.disputes, 1);
  const correction = revise("complete", {
    on,
    change: { type: "correct", target: 4, previous: 1200000, amount: 1000000, source: "Statement" },
  });
  assert.deepEqual(
    outcomes([correction], on).periods.map((r) => r.credited),
    [1000000, 1600000],
  );
  assert.equal(percent(99999999, 100000000), ">99.99%");
  assert.equal(percent(0, 0), "—");
  assert.equal(percent(1, 100000000), "<0.01%");
  assert.throws(() =>
    revise("winter", { on, change: { type: "update", action: "claim", minutes: 2, source: "Email" } }),
  );
});

test("a reported short credit pauses outreach, needs evidence, and never inflates cash", () => {
  const credit = update("receipt", 3150000);
  const initial = get("winter").entries.slice(0, 2);
  const run = (...changes: Entry[]) =>
    replay({ id: "short", entries: [...initial, credit, ...changes] });
  const check = update("deduction", 350000),
    confirm = update("confirmDeduction"),
    remove = update("removeDeduction");
  const pending = run(check);
  assert.equal(progress(pending)?.open, 350000);
  assert.equal(dealTask(pending, on).kind, "review");
  assert.throws(() => run(check, update("resume")));
  assert.throws(() => run(update("deduction", 350001)));
  assert.throws(() => run(confirm));
  const done = run(check, confirm);
  const dashboard = overviewData(workQueue([done], on));
  assert.equal(dashboard.deductions, 350000);
  assert.equal(dashboard.received, 3150000);
  assert.equal(dashboard.total, 0);
  assert.deepEqual(progress(done), { opening: 3500000, received: 3150000, open: 0, percent: "90%" });
  assert.match(caseBrief(done, on, false), /Confirmed deduction · ₹3,500/);
  assert.equal(dealTask(done, on).kind, "closed");
  assert.equal(workQueue([done], on)[0].title, "Settled with deduction");
  assert.equal(outcomes([done], "2027-05-01").periods[1].credited, 3150000);
  assert.equal(outcomes([done], "2027-05-01").periods[1].opening, 3500000);
  const undo = run(check, confirm, remove);
  assert.equal(progress(undo)?.open, 350000);
  assert.equal(undo.recovery?.policy.paused, true);
  assert.throws(() => run(check, update("claim"), confirm));
});

test("unpaid work can start in a held state from the original message", () => {
  const start = get("winter").entries[0].change;
  if (start.type !== "start") throw Error();
  const add = (response: "object" | "objectClaim" | "dispute" | "refusal" | "claim") =>
    replay({
      id: "from-chat",
      entries: [{ on, change: { ...start, opening: { due: null, blocker: "unknown", response } } }],
    });
  const stopped = add("objectClaim");
  assert.equal(stopped.recovery?.contact, "objected");
  assert.equal(stopped.recovery?.pendingClaim, start.source);
  assert.equal(dealTask(stopped, on).action, "verify_claim");
  assert.equal(add("object").recovery?.contact, "objected");
  assert.equal(add("claim").recovery?.pendingClaim, start.source);
  assert.equal(add("dispute").recovery?.policy.disputed, true);
  assert.equal(add("dispute").disputedPart?.accepted, undefined);
  const refusal = add("refusal");
  assert.equal(refusal.recovery?.refusal?.amountMinor, start.offer.fee);
  assert.match(caseBrief(refusal, on, false), /refused the full outstanding amount/);
  assert.equal(progress(refusal)?.received, 0);
  assert.equal(dealTask(refusal, on).kind, "review");
});

test("invoice overlap changes the proposed follow-up without silently removing the private balance", () => {
  const winter = get("winter");
  const row = workQueue([winter], on, [], false, new Set([winter.name.toLowerCase()]))[0];
  assert.equal(row.title, "Check matching invoice");
  assert.equal(row.open, 1500000);
});

test("an invoice lookup problem does not invent a contact objection in the private record", () => {
  const d = get("winter");
  assert.equal(workQueue([d], on, [], false, new Set(), true)[0].title, "Check invoices you sent");
  assert.match(caseBrief(d, on, true), /Review contact restrictions/);
  assert.doesNotMatch(caseBrief(d, on, true), /contact objection/);
});
