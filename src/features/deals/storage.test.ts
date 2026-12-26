import { test } from "node:test";
import assert from "node:assert/strict";
import { replay, type RecordSet } from "./model";
import { remainingCash } from "../collections/collectant-workflow";
import { PGlite } from "@electric-sql/pglite";

import { user, other, org, deal, prepareDatabase, indiaDay } from "./testing/fixture";

test("private deal migration enforces workspace, actor, append order and concurrent revisions", async () => {
  const db = new PGlite();
  try {
    await prepareDatabase(db);
    const headers = (id: string) => `set request.headers='{"x-organization-id":"${id}"}'`;
    await db.exec(`set role authenticated; set test.actor='${user}'; ${headers(org)};`);
    const today = await indiaDay(db);
    const entries = JSON.stringify([
      {
        on: today,
        change: {
          type: "start",
          payer: "Studio",
          name: "Winter",
          source: "Brief",
          opening: { due: "2026-12-10", blocker: "unknown" },
          offer: { scope: "One reel", fee: 500000, terms: "", usage: "" },
        },
      },
    ]);
    const insert = "insert into deal_records(organization_id,actor_id,id,entries) values ($1,$2,$3,$4)";
    await assert.rejects(db.query(insert, [org, other, deal, entries]), /row-level security/);
    const linked = (clientId: string) =>
      JSON.stringify([
        { ...JSON.parse(entries)[0], change: { ...JSON.parse(entries)[0].change, clientId } },
      ]);
    await assert.rejects(db.query(insert, [org, user, deal, linked(other)]), /Client unavailable/);
    await assert.rejects(
      db.query(insert, [org, user, deal, entries.replace(today, "2100-01-01")]),
      /event date/,
    );
    await db.query(insert, [org, user, deal, linked(deal)]);
    await assert.rejects(db.query(insert, [org, user, other, entries]), /duplicate key/);
    // The API writes all selected openings in one statement. A collision
    // in the last row must also undo the first row of that statement.
    await assert.rejects(
      db.query(insert + ",($1,$2,$5,$6)", [
        org,
        user,
        other,
        entries.replace("Winter", "First row"),
        crypto.randomUUID(),
        entries.replace("Winter", "  WINTER  "),
      ]),
      /duplicate key/,
    );
    assert.equal((await db.query("select id from deal_records")).rows.length, 1);
    const add =
      "update deal_records set entries = entries || $1::jsonb where revision = 1 returning revision";
    const change = JSON.stringify([
      { on: today, change: { type: "update", action: "delivery", source: "Email" } },
    ]);
    const invalidUpdate = (action: string, fields: object) =>
      db.query(add, [
        JSON.stringify([
          { on: today, change: { type: "update", action, source: "Statement", ...fields } },
        ]),
      ]);
    await assert.rejects(invalidUpdate("position", { acknowledged: 1000 }), /current payer position/);
    await assert.rejects(invalidUpdate("reviewLater", { date: today }), /Invalid payment update/);
    await assert.rejects(
      invalidUpdate("recommit", { amount: 500000, date: today }),
      /current payer position/,
    );
    await assert.rejects(
      invalidUpdate("refusal", { amount: 500000, acknowledged: 500001 }),
      /open balance/,
    );
    await assert.rejects(
      invalidUpdate("dispute", { amount: 400000, acknowledged: 100001 }),
      /open balance/,
    );
    await assert.rejects(
      invalidUpdate("dispute", { amount: 400000, acknowledged: 0 }),
      /Invalid payment update/,
    );
    await assert.rejects(
      invalidUpdate("receipt", { amount: 400000, acknowledged: 10000 }),
      /Invalid payment update/,
    );
    const [a, b] = await Promise.all([db.query(add, [change]), db.query(add, [change])]);
    assert.equal(a.rows.length + b.rows.length, 1);
    await assert.rejects(
      db.query("update deal_records set entries = $1", [entries]),
      /additional event/,
    );
    // People can delete their own cases, and nobody else's.
    const deleted = async () => (await db.query("delete from deal_records returning id")).rows.length;
    const size = async () => (await db.query("select id from deal_records")).rows.length;
    await db.exec(`set test.actor='${other}'`);
    assert.equal(await size(), 0);
    assert.equal(await deleted(), 0);
    await db.exec(`set test.actor='${user}'; ${headers(other)};`);
    assert.equal(await size(), 0);
    assert.equal(await deleted(), 0);
    await db.exec(headers(org));
    const membership = (changes: string) =>
      db.exec(`reset role; update organization_members set ${changes}
      where organization_id='${org}' and user_id='${user}'; set role authenticated;`);
    for (const changes of [
      "role='accountant'",
      "role='viewer'",
      "role='member', revoked_at=now()",
      "revoked_at=null, joined_at=null",
    ]) {
      await membership(changes);
      assert.equal(await size(), 0);
      assert.equal(await deleted(), 0);
      await assert.rejects(
        db.query(insert, [org, user, other, entries.replace("Winter", "Summer")]),
        /row-level security/,
      );
    }
    await membership("role='admin', joined_at=now()");
    assert.equal(await size(), 1);
    // Test against the same database transaction path as the authenticated API.
    await assert.rejects(db.query("select * from deal_active_credits"), /permission denied/);
    await db.query(insert, [org, user, other, entries.replace("Winter", "Spring")]);
    const appendEvent = (id: string, change: object) =>
      db.query<{ revision: number }>(
        "update deal_records set entries = entries || $1::jsonb where id = $2 returning revision",
        [JSON.stringify([{ on: today, change }]), id],
      );
    const credit = { type: "update", action: "receipt", amount: 500000, source: "Credit 42" };
    const correction = {
      type: "correct",
      target: 3,
      previous: 500000,
      amount: 125000,
      source: "Amount typo",
    };
    await assert.rejects(appendEvent(deal, { ...credit, amount: 0.5 }), /Invalid payment amount/);
    await assert.rejects(appendEvent(deal, { ...credit, amount: 500001 }), /exceed opening balance/);
    await assert.rejects(appendEvent(deal, { ...credit, action: "delivery" }), /Invalid payment update/);
    assert.equal((await appendEvent(deal, credit)).rows[0].revision, 3);
    await assert.rejects(appendEvent(deal, { ...correction, amount: 500001 }), /exceed opening balance/);
    await assert.rejects(
      appendEvent(other, { ...credit, source: " credit    42 " }),
      /deal_credit_reference/,
    );
    // A failed collision rolls the entire event back, leaving the second deal at revision 1.
    assert.equal((await appendEvent(deal, correction)).rows[0].revision, 4);
    await assert.rejects(appendEvent(deal, correction), /current credit/);
    await assert.rejects(appendEvent(other, credit), /deal_credit_reference/);
    await assert.rejects(
      appendEvent(other, { ...correction, previous: 125000, amount: 0 }),
      /current credit/,
    );
    assert.equal(
      (await appendEvent(deal, { ...correction, previous: 125000, amount: 0 })).rows[0].revision,
      5,
    );
    assert.equal((await appendEvent(other, credit)).rows[0].revision, 2);
    await db.exec(`set test.actor='${other}'`);
    await db.query(insert, [org, other, deal, entries]);
    assert.equal((await appendEvent(deal, credit)).rows[0].revision, 2);
    await db.exec(`set test.actor='${user}'`);
    const loaded = await db.query<RecordSet>("select id,entries from deal_records");
    const balances = new Map(loaded.rows.map((row) => [row.id, remainingCash(replay(row).recovery!)]));
    assert.deepEqual(
      balances,
      new Map([
        [deal, 500000],
        [other, 0],
      ]),
    );
    const newId = crypto.randomUUID();
    const offerOnly = JSON.parse(entries);
    delete offerOnly[0].change.opening;
    offerOnly[0].change.name = "Revised offer";
    await db.query(insert, [org, user, newId, JSON.stringify(offerOnly)]);
    const collect = { type: "collect", source: "Email", balance: 500000, due: null, blocker: "unknown" };
    await assert.rejects(appendEvent(newId, credit), /tracking state/);
    await assert.rejects(appendEvent(newId, collect), /agreed balance/);
    await appendEvent(newId, {
      type: "compare",
      offer: { ...offerOnly[0].change.offer, fee: 300000 },
      source: "Revised brief",
    });
    await appendEvent(newId, { type: "confirm", useDraft: true, source: "Email" });
    await assert.rejects(appendEvent(newId, collect), /agreed balance/);
    await appendEvent(newId, { ...collect, balance: 250000 });
    await assert.rejects(appendEvent(newId, { ...credit, source: "Another" }), /exceed opening balance/);
    await appendEvent(newId, { ...credit, amount: 225000, source: "Another" });
    const deduction = { type: "update", action: "deduction", source: "Client breakdown", amount: 25000 };
    const confirm = { type: "update", action: "confirmDeduction", source: "Checked supporting record" };
    const extra = { ...credit, amount: 25000, source: "Additional credit" };
    await assert.rejects(appendEvent(newId, confirm), /reported deduction/);
    await assert.rejects(appendEvent(newId, { ...deduction, amount: 30000 }), /reported deduction/);
    await appendEvent(newId, deduction);
    await appendEvent(newId, confirm);
    await assert.rejects(appendEvent(newId, extra), /exceed opening balance/);
    const saved = (await db.query<RecordSet>("select id,entries from deal_records where id=$1", [newId]))
      .rows[0];
    const settled = replay(saved);
    assert.equal(settled.deduction?.verified, true);
    assert.equal(remainingCash(settled.recovery!), 0);
    await appendEvent(newId, {
      type: "update",
      action: "removeDeduction",
      source: "Adjustment reversed",
    });
    await appendEvent(newId, extra);
    await db.exec("set role anon");
    await assert.rejects(size(), /permission denied/);
    await assert.rejects(deleted(), /permission denied/);
  } finally {
    await db.close();
  }
});

test("database rejects malformed history and enforces contact objections across private projects", async () => {
  const db = new PGlite();
  try {
    await prepareDatabase(db);
    const on = await indiaDay(db);
    await db.exec(
      `set role authenticated; set test.actor='${user}'; set request.headers='{"x-organization-id":"${org}"}'`,
    );
    const offer = { fee: 3500000, scope: "Two reels", terms: "", usage: "" };
    const opening = { due: null, blocker: "unknown" };
    const start = {
      type: "start",
      payer: "Sample House",
      name: "Film",
      source: "Agency chat",
      offer,
      opening,
      clientId: deal,
    };
    const add = (id: string, change: object, actor = user) =>
      db.query("insert into deal_records (organization_id,actor_id,id,entries) values ($1,$2,$3,$4)", [
        org,
        actor,
        id,
        JSON.stringify([{ on, change }]),
      ]);
    const append = (id: string, action: string, extra: object = {}) =>
      db.query("update deal_records set entries=entries || $1::jsonb where id=$2 returning revision", [
        JSON.stringify([{ on, change: { type: "update", action, source: "Chat", ...extra } }]),
        id,
      ]);
    for (const bad of [
      { ...start, source: "\t" },
      { ...start, payer: "\n" },
      { ...start, privateNote: "Should not persist" },
      { ...start, opening: { ...opening, extra: true } },
      { ...start, offer: { ...offer, terms: "x".repeat(161) } },
      { ...start, offer: { ...offer, unexpected: "Extra" } },
    ])
      await assert.rejects(add(deal, bad), /Invalid/);
    await add(deal, start);
    for (const [action, extra] of [
      ["receipt", { amount: 5000, stopContact: true }],
      ["refusal", { amount: 5000, stopContact: false }],
      ["dispute", { stopContact: "true" }],
      ["blocker", { blocker: "not_a_reason" }],
      ["promise", { date: "yesterday", amount: 5000 }],
      ["promise", { date: "2000-01-01", amount: 5000 }],
      ["dateConfirmed", { date: null }],
      ["delivery", { privateNote: "Invalid" }],
    ] as const)
      await assert.rejects(append(deal, action, extra), /Invalid/);
    await assert.rejects(append(deal, "sent"), /No contact permission/);
    await append(deal, "authorize");
    await add(other, {
      ...start,
      name: "Summer",
      payer: "Renamed studio",
      opening: { ...opening, response: "objectClaim" },
    });
    await assert.rejects(append(deal, "sent"), /Contact objection/);
    const third = crypto.randomUUID();
    await add(third, { ...start, name: "Winter", payer: "  RENAMED    Studio ", clientId: undefined });
    await assert.rejects(append(third, "authorize"), /Contact objection/);
    for (const issue of ["dispute", "refusal"]) {
      const original = crypto.randomUUID(),
        repeat = crypto.randomUUID();
      const details = { ...start, payer: "New payer " + issue, clientId: undefined };
      await add(original, { ...details, name: "Original " + issue });
      await add(repeat, { ...details, name: "Repeat " + issue });
      await append(repeat, "authorize");
      await append(original, issue, { amount: 3500000, stopContact: true });
      await append(original, issue === "dispute" ? "resolve" : "changed");
      await assert.rejects(
        append(original, issue, { amount: 3500000, stopContact: true }),
        /current payer position/,
      );
      await assert.rejects(append(repeat, "sent"), /Contact objection/);
      await assert.rejects(append(repeat, "authorize"), /Contact objection/);
      await append(original, "receipt", { amount: 10000, source: "Private credit " + issue });
    }
    await append(deal, "receipt", { amount: 3150000 });
    await assert.rejects(
      db.query("update deal_records set entries=entries || $1::jsonb where id=$2", [
        JSON.stringify([
          {
            on,
            change: { type: "correct", target: "3", previous: 3150000, amount: 0, source: "Wrong type" },
          },
        ]),
        deal,
      ]),
      /current credit/,
    );
    const loaded = await db.query<RecordSet>("select id,entries from deal_records where id=$1", [deal]);
    assert.equal(loaded.rows[0].entries.length, 3);
    assert.equal(remainingCash(replay(loaded.rows[0]).recovery!), 350000);
    await db.exec(`set test.actor='${other}'`);
    await add(deal, start, other);
    await append(deal, "authorize");
  } finally {
    await db.close();
  }
});
