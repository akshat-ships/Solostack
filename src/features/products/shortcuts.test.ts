import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { org, user, other, prepareDatabase } from "../deals/testing/fixture";
import { isSelection, parseSnapshot, validRevision } from "./shortcut-state";
import { products } from "./catalog";

test("shortcut validation distinguishes default, unpinned and missing menus", () => {
  assert.deepEqual(parseSnapshot(null), { ids: null, revision: 0 });
  assert.deepEqual(parseSnapshot({ product_ids: null, revision: 4 }), { ids: null, revision: 4 });
  assert.deepEqual(parseSnapshot({ product_ids: [], revision: 5 }), { ids: [], revision: 5 });
  for (const value of [
    { role: "owner" },
    ["admin"],
    ["collectant", "collectant"],
    [null],
    "collectant",
    undefined,
  ])
    assert.equal(isSelection(value), false);
  for (const value of [null, -1, 0.1, "1", 2147483647, NaN]) assert.equal(validRevision(value), false);
  assert.equal(parseSnapshot({ product_ids: ["admin"], revision: 5 }), null);
});

test("shortcut migration isolates people and orgs, and stale updates leave the newer menu intact", async () => {
  const db = new PGlite();
  try {
    await prepareDatabase(db);
    await db.exec(await readFile("supabase/migrations/0122_product_shortcuts.sql", "utf8"));
    const asActor = (actor: string, activeOrg: string) =>
      db.exec(
        `set role authenticated; set test.actor='${actor}'; set request.headers='{"x-organization-id":"${activeOrg}"}';`,
      );
    await asActor(user, org);
    const create =
      "insert into product_shortcuts(organization_id,actor_id,product_ids) values($1,$2,$3) returning revision";
    const rows = async () =>
      (await db.query("select product_ids, revision from product_shortcuts")).rows;
    await assert.rejects(db.query(create, [org, other, ["collectant"]]), /row-level security/);
    await assert.rejects(db.query(create, [other, user, ["collectant"]]), /row-level security/);
    await assert.rejects(db.query(create, [org, user, ["admin"]]), /check constraint/);
    await db.query(create, [org, user, products.map((p) => p.slug)]);
    await assert.rejects(db.query(create, [org, user, ["invoices"]]), /duplicate key/);
    const write =
      "update product_shortcuts set product_ids=$1,revision=revision+1 where revision=$2 returning revision";
    await db.query(write, [["collectant", "reviewer"], 1]);
    assert.deepEqual((await db.query(write, [["negotiator"], 1])).rows, []);
    assert.deepEqual(await rows(), [{ product_ids: ["collectant", "reviewer"], revision: 2 }]);
    await asActor(other, org);
    assert.deepEqual(await rows(), []);
    await asActor(user, other);
    assert.deepEqual(await rows(), []);
    await asActor(user, org);
    await db.query(write, [[], 2]);
    assert.deepEqual(await rows(), [{ product_ids: [], revision: 3 }]);
    await db.query(write, [null, 3]);
    assert.deepEqual(await rows(), [{ product_ids: null, revision: 4 }]);
    await db.exec(
      `reset role; update organization_members set role='accountant' where user_id='${user}' and organization_id='${org}'`,
    );
    await asActor(user, org);
    assert.deepEqual(await rows(), []);
    await assert.rejects(db.query(create, [org, user, []]), /row-level security/);
  } finally {
    await db.close();
  }
});
