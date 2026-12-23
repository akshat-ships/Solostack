import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { prepareDatabase, indiaDay, org, user, other, deal } from "./testing/fixture";
import { testClient } from "./testing/transport";
import { canCopyDraft, writeBalances, readWorkspace, writeDeal, type Scope } from "./repository";
import { replay, type Entry, type Change } from "./model";
import { saveOnce } from "./save-confirmation";
import { progress } from "./recovery";
import { cashReceived, remainingCash } from "../collections/collectant-workflow";

const creator = { actor_id: user, organization_id: org };
const teammate = { actor_id: other, organization_id: org };
const personal = { actor_id: user, organization_id: other };
const noLinks = async () => [];

function connect(db: PGlite, scope: Scope, day: string) {
  const { client, errors } = testClient(db, scope);
  async function load(as: Scope = scope) {
    const result = await readWorkspace(client, as, day);
    assert.equal(result.incomplete, false);
    return result.records.map(replay);
  }
  return {
    load,
    errors,
    save: (id: string, revision: number, change: Change) =>
      writeDeal(client, scope, id, revision, { on: day, change }, day, noLinks),
    copy: (id: string, revision: number) => canCopyDraft(client, scope, id, revision, day, noLinks),
    batch: (inputs: { id: string; entries: Entry[] }[]) => writeBalances(client, scope, inputs, day),
  };
}

function start(name: string, payer = "Fictional Agency") {
  return {
    type: "start",
    name,
    payer,
    source: "Agency message",
    offer: { fee: 3500000, scope: "Two reels", usage: "", terms: "" },
    opening: { blocker: "unknown", due: null },
  } as const;
}
const credit = (source: string, amount: number) =>
  ({ type: "update", action: "receipt", amount, source }) as const;

test("Deals pilot with simulated sessions and the PostgreSQL migration", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "stackivo-pilot-"));
  let db = new PGlite(dir);
  try {
    await prepareDatabase(db);
    const day = await indiaDay(db);
    const sessions: ReturnType<typeof connect>[] = [];
    const login = (scope: Scope) => {
      const app = connect(db, scope, day);
      sessions.push(app);
      return app;
    };
    const owner = login(creator);
    const batchRow = (name: string) => ({
      id: crypto.randomUUID(),
      entries: [{ on: day, change: start(name) }],
    });
    await t.test(
      "private case, credit and documented deduction survive a database restart",
      async () => {
        assert.ok(await owner.save(deal, 0, start("Reels")));
        assert.ok(await owner.save(deal, 1, credit("Credit A", 3150000)));
        assert.ok(
          await owner.save(deal, 2, {
            type: "update",
            action: "deduction",
            amount: 350000,
            source: "Statement",
          }),
        );
        assert.ok(
          await owner.save(deal, 3, { type: "update", action: "confirmDeduction", source: "Breakdown" }),
        );
        await db.close();
        db = new PGlite(dir);
        const restored = await login(creator).load();
        assert.equal(restored.length, 1);
        assert.equal(remainingCash(restored[0].recovery!), 0);
        assert.equal(cashReceived(restored[0].recovery!), 3150000);
        assert.equal(progress(restored[0])?.percent, "90%");
        assert.equal(restored[0].deduction?.amount, 350000);
      },
    );
    if (t.signal.aborted) return;
    const app = login(creator);
    await t.test(
      "another member and a second organisation can reuse identifiers without seeing each other",
      async () => {
        for (const session of [login(teammate), login(personal)]) {
          assert.deepEqual(await session.load(), []);
          assert.deepEqual(await session.load(creator), []);
          assert.ok(await session.save(deal, 0, start("Reels")));
          assert.ok(await session.save(deal, 1, credit("Credit A", 500000)));
        }
        assert.deepEqual(await app.load(teammate), []);
        assert.deepEqual(await app.load(personal), []);
        assert.equal((await app.load())[0].entries.length, 4);
      },
    );
    await t.test(
      "a duplicate rolls back the whole selection and valid imports survive two-row pages",
      async () => {
        const rows = [batchRow("A"), batchRow("B"), batchRow("C"), batchRow("D")];
        assert.equal(await app.batch([rows[0], batchRow(" Reels ")]), false);
        assert.equal((await app.load()).length, 1);
        assert.ok(await app.batch(rows));
        const loaded = await app.load();
        assert.equal(loaded.length, 5);
        assert.equal(new Set(loaded.map((row) => row.id)).size, 5);
        assert.equal(await app.save(rows[0].id, 1, credit("Credit A", 10000)), false);
      },
    );
    await t.test("two devices recording the same outstanding cash cannot both commit", async () => {
      const another = login(creator);
      assert.ok(
        await app.save(deal, 4, { type: "update", action: "removeDeduction", source: "Reversed" }),
      );
      const attempts = await Promise.all([
        app.save(deal, 5, credit("Credit B", 350000)),
        another.save(deal, 5, credit("Credit C", 350000)),
      ]);
      assert.deepEqual(attempts.sort(), [false, true]);
      const result = (await another.load()).find((row) => row.id === deal)!;
      assert.equal(result.entries.length, 6);
      assert.equal(cashReceived(result.recovery!), 3500000);
      assert.equal(remainingCash(result.recovery!), 0);
    });
    await t.test(
      "live invoice overlap and a new objection on another deal stop copying across devices",
      async () => {
        const id = crypto.randomUUID();
        const project = start("Film", "Film Studio");
        assert.ok(
          await app.save(id, 0, { ...project, opening: { ...project.opening, due: "2020-02-01" } }),
        );
        assert.ok(
          await app.save(id, 1, { type: "update", action: "authorize", source: "Confirmed contact" }),
        );
        assert.ok(await app.copy(id, 2));
        await db.query(
          "insert into invoices(id, organization_id, invoice_number, currency, status, total_amount) values($1,$2,'Film','INR','sent',35000)",
          [id, org],
        );
        assert.equal(await app.copy(id, 2), false);
        await db.query("update invoices set status='paid' where id=$1", [id]);
        assert.ok(await app.copy(id, 2));
        const next = start("Photo", " Film  Studio ");
        assert.ok(
          await login(creator).save(crypto.randomUUID(), 0, {
            ...next,
            opening: { ...next.opening, response: "objectClaim" },
          }),
        );
        assert.equal(await app.copy(id, 2), false);
        assert.equal(await app.save(id, 2, { type: "update", action: "sent", source: "Reply" }), false);
        assert.ok(await app.save(id, 2, credit("Credit D", 100000)));
      },
    );
    await t.test(
      "a lost acknowledgement confirms an exact bank credit without a second write",
      async () => {
        const row = batchRow("Project on an unstable connection");
        assert.ok(await app.batch([row]));
        const before = await app.load();
        const received = credit("Bank entry E", 1250000);
        const expected = before.map((item) =>
          item.id === row.id
            ? { ...row, entries: [...row.entries, { on: day, change: received }] }
            : item,
        );
        let writes = 0;
        const lost = async () => {
          writes++;
          const success = await app.save(row.id, 1, received);
          if (success) throw Error("Simulated response loss");
          return false;
        };
        const read = () => login(creator).load();
        assert.equal(await saveOnce(lost, read, expected, day), true);
        assert.equal(writes, 1);
        const updated = (await read()).find((item) => item.id === row.id)!;
        assert.equal(updated.entries.length, 2);
        assert.equal(remainingCash(updated.recovery!), 2250000);
        const wrong = before.map((item) =>
          item.id === row.id
            ? {
                ...row,
                entries: [...row.entries, { on: day, change: credit("Different reference", 1250000) }],
              }
            : item,
        );
        assert.equal(await saveOnce(async () => false, read, wrong, day), false);
        assert.equal(
          await saveOnce(
            async () => false,
            async () => null,
            expected,
            day,
          ),
          false,
        );
        assert.equal(
          await saveOnce(
            async () => false,
            () => login(teammate).load(),
            expected,
            day,
          ),
          false,
        );
      },
    );
    await t.test(
      "an uncertain bulk result needs every selected row and unchanged earlier histories",
      async () => {
        const before = await app.load();
        const batch = [batchRow("Last A"), batchRow("Last B")];
        const expected = [...batch, ...before];
        const read = () => login(creator).load();
        assert.equal(
          await saveOnce(
            async () => {
              await app.batch(batch);
              return false;
            },
            read,
            expected,
            day,
          ),
          true,
        );
        assert.equal(await saveOnce(async () => false, read, [batch[0], ...before], day), false);
        await app.save(batch[1].id, 1, credit("Bank entry F", 125000));
        assert.equal(await saveOnce(async () => false, read, expected, day), false);
      },
    );
    await t.test("reopen a refusal, schedule a check and replace it with a full promise", async () => {
      const id = crypto.randomUUID();
      const project = start("Script", "Payer A");
      const source = "Payer email";
      const date = "2099-01-01";
      assert.ok(
        await app.save(id, 0, {
          ...project,
          opening: { due: "2020-01-01", blocker: "unknown", response: "refusal" },
        }),
      );
      assert.ok(
        await app.save(id, 1, { type: "update", action: "position", acknowledged: 3500000, source }),
      );
      assert.ok(
        await app.save(id, 2, { type: "update", action: "reviewLater", date, source: "Private review" }),
      );
      const waiting = (await app.load()).find((d) => d.id === id)!;
      assert.equal(waiting.admission?.amount, 3500000);
      assert.equal(waiting.privateReview, date);
      assert.ok(
        await app.save(id, 3, { type: "update", action: "recommit", amount: 3500000, date, source }),
      );
      const promised = (await app.load()).find((d) => d.id === id)!;
      assert.equal(promised.recovery?.policy.promise?.date, date);
      assert.equal(promised.privateReview, undefined);
      assert.equal(progress(promised)?.received, 0);
    });
    await t.test("save a revised breakdown on a partially paid opening dispute", async () => {
      const id = crypto.randomUUID();
      const project = start("Design", "Payer B");
      assert.ok(
        await app.save(id, 0, { ...project, opening: { ...project.opening, response: "dispute" } }),
      );
      assert.ok(await app.save(id, 1, credit("Credit for design", 1000000)));
      assert.ok(
        await app.save(id, 2, {
          type: "update",
          action: "position",
          amount: 500000,
          acknowledged: 2000000,
          source: "Accounts email",
        }),
      );
      const revised = (await app.load()).find((d) => d.id === id)!;
      assert.equal(revised.disputedPart?.accepted?.amount, 2000000);
      assert.equal(progress(revised)?.open, 2500000);
    });
    await t.test(
      "revoking membership removes access and prevents writes from an open session",
      async () => {
        await db.query(
          "update organization_members set revoked_at=now() where organization_id=$1 and user_id=$2",
          [org, user],
        );
        assert.deepEqual(await app.load(), []);
        assert.equal(await app.save(crypto.randomUUID(), 0, start("Blocked")), false);
        assert.equal((await login(teammate).load()).length, 1);
        assert.equal((await login(personal).load()).length, 1);
      },
    );
    for (const session of sessions) assert.deepEqual(session.errors, []);
  } finally {
    await db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
