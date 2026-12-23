import { initial } from "@/app/deal-preview/sample";
import { asOrgClient } from "@/lib/supabase/org-client";
import { readInvoiceIndex } from "./invoice-index";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import {
  canCopyDraft,
  matchesScope,
  readWorkspace,
  writeBalances,
  writeDeal,
  type DealDb,
} from "./repository";
import type { Entry } from "./model";

const day = "2026-12-21";
const scope = {
  actor_id: "11111111-1111-4111-8111-111111111111",
  organization_id: "22222222-2222-4222-8222-222222222222",
};
const first = "33333333-3333-4333-8333-333333333333";
const second = "44444444-4444-4444-8444-444444444444";
const start = {
  on: day,
  change: {
    type: "start",
    payer: "Studio",
    name: "Reels",
    source: "Chat",
    opening: { due: null, blocker: "unknown" },
    offer: { fee: 3500000, scope: "Two reels", usage: "", terms: "" },
  },
} as const;
const a = { id: first, entries: [start] };
const b = { id: second, entries: [{ ...start, change: { ...start.change, name: "Photos" } }] };
const noLinks = async () => [];
const permission: Entry = {
  on: day,
  change: { type: "update", action: "authorize", source: "Agency email" },
};

// Exercise the installed Supabase request builder without a network connection.
// The separate storage test executes the migration and policies in PostgreSQL.
function transport(...responses: { body: unknown; range?: string; status?: number }[]) {
  const calls: {
    method: string;
    params: URLSearchParams;
    prefer: string | null;
    body: unknown;
    path: string;
  }[] = [];
  const db = createClient("http://localhost:54321", "fixture", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (url, init) => {
        const request = new Request(url, init);
        const { searchParams: params, pathname: path } = new URL(request.url);
        const payload = await request.text();
        calls.push({
          method: request.method,
          params,
          prefer: request.headers.get("prefer"),
          body: payload ? JSON.parse(payload) : null,
          path,
        });
        const res = responses.shift();
        if (!res) return new Response("Unexpected request", { status: 400 });
        return Response.json(res.body, {
          status: res.status ?? 200,
          headers: res.range ? { "Content-Range": res.range } : {},
        });
      },
    },
  }) as unknown as DealDb;
  return { db, calls };
}

test("a smaller server cap cannot hide the last balance", async () => {
  const { db, calls } = transport(
    { body: [a], range: "0-0/2", status: 206 },
    { body: [b], range: "0-0/*" },
  );
  assert.deepEqual(await readWorkspace(db, scope, day), { records: [a, b], incomplete: false });
  assert.equal(calls.length, 2);
  assert.match(calls[0].prefer ?? "", /count=exact/);
  for (const c of calls) {
    assert.equal(c.path, "/rest/v1/deal_records");
    assert.equal(c.params.get("actor_id"), "eq." + scope.actor_id);
    assert.equal(c.params.get("organization_id"), "eq." + scope.organization_id);
    assert.equal(c.params.get("order"), "id.asc");
  }
  assert.equal(calls[1].params.get("id"), "gt." + first);
});

test("an empty workspace must be confirmed, missing counts and incomplete reads fail closed", async () => {
  assert.deepEqual(await readWorkspace(transport({ body: [], range: "*/0" }).db, scope, day), {
    records: [],
    incomplete: false,
  });
  for (const { db } of [
    transport({ body: [] }),
    transport({ body: { code: "42P01" }, status: 400 }),
    transport({ body: [a], range: "0-0/2" }, { body: [] }),
    transport({ body: [a], range: "0-0/2" }, { body: [a] }),
  ])
    await assert.rejects(readWorkspace(db, scope, day), /complete workspace/);
});

test("a new contact objection, invalid history or future entry on a different deal blocks contact", async () => {
  for (const extra of [
    { on: day, change: { type: "update", action: "object", source: "Chat" } },
    { on: day, change: { type: "invalid" } },
    { on: "2026-12-22", change: { type: "update", action: "delivery", source: "Link" } },
  ]) {
    const { db, calls } = transport(
      { body: { entries: a.entries } },
      { body: [a], range: "0-0/2" },
      { body: [{ ...b, entries: [...b.entries, extra] }] },
    );
    assert.equal(await writeDeal(db, scope, first, 1, permission, day, noLinks), false);
    assert.deepEqual(
      calls.map((c) => c.method),
      ["GET", "GET", "GET"],
    );
  }
});

test("a linked client pause blocks authorisation even when the deal still looks eligible", async () => {
  const linked = { id: first, entries: [{ ...start, change: { ...start.change, clientId: second } }] };
  const { db, calls } = transport(
    { body: { entries: linked.entries } },
    { body: [linked], range: "0-0/1" },
  );
  let checked = false;
  const ok = await writeDeal(db, scope, first, 1, permission, day, async (org, ids) => {
    checked = true;
    assert.equal(org, scope.organization_id);
    assert.deepEqual(ids, [second]);
    return [{ id: second, name: "Studio", paused: true, needsReview: false }];
  });
  assert.ok(checked);
  assert.equal(ok, false);
  assert.equal(calls.length, 2);
});

test("expected revision applies to both read and write, and unconfirmed writes never count", async () => {
  const credit: Entry = {
    on: day,
    change: { type: "update", action: "receipt", amount: 3150000, source: "Credit 123" },
  };
  for (const response of [
    { body: { revision: 2 } },
    { body: { revision: 3 } },
    { body: { code: "PGRST116" }, status: 406 },
  ]) {
    const { db, calls } = transport({ body: { entries: a.entries } }, response);
    assert.equal(
      await writeDeal(db, scope, first, 1, credit, day, noLinks),
      response.body.revision === 2,
    );
    assert.deepEqual(
      calls.map((c) => c.method),
      ["GET", "PATCH"],
    );
    for (const { params } of calls) {
      assert.equal(params.get("revision"), "eq.1");
      assert.equal(params.get("id"), "eq." + first);
      assert.equal(params.get("organization_id"), "eq." + scope.organization_id);
      assert.equal(params.get("actor_id"), "eq." + scope.actor_id);
    }
    assert.deepEqual(calls[1].body, { entries: [start, credit] });
  }
});

test("each insert uses the server identity, selected rows share a single write", async () => {
  assert.equal(matchesScope(scope, null), false);
  assert.equal(matchesScope(scope, { ...scope, actor_id: first }), false);
  assert.equal(matchesScope(scope, { ...scope, organization_id: second }), false);
  const empty = { body: [], range: "*/0" };
  const { db, calls: requests } = transport(
    empty,
    { body: { revision: 1 } },
    empty,
    { body: [{ id: first }, { id: second }] },
    empty,
    { body: { code: "23505" }, status: 409 },
  );
  assert.equal(await writeDeal(db, scope, first, 0, start, day, noLinks), true);
  assert.equal(await writeBalances(db, scope, [a, b], day), true);
  assert.equal(await writeBalances(db, scope, [a, b], day), false);
  await assert.rejects(writeBalances(db, scope, [a, a], day));
  assert.equal(await writeDeal(db, scope, first, 0, start, "2026-12-22", noLinks), false);
  const calls = requests.filter((c) => c.path === "/rest/v1/deal_records");
  assert.deepEqual(
    calls.map((c) => c.method),
    ["POST", "POST", "POST"],
  );
  assert.deepEqual(calls[0].body, { ...a, ...scope });
  assert.deepEqual(calls[1].body, [
    { ...a, ...scope },
    { ...b, ...scope },
  ]);
});

const invoice = {
  id: "099",
  invoice_number: " REELS ",
  due_date: null,
  currency: "INR",
  total_amount: 35000,
  status: "sent",
  payment_amount: 0,
};
const earlier = Array.from({ length: 40 }, (_, i) => ({
  ...invoice,
  id: String(i).padStart(3, "0"),
  invoice_number: "INV-" + i,
  due_date: "2026-12-22",
}));
test("the invoice preview stays at five but reference checks include page two and undated balances", async () => {
  const { db, calls } = transport(
    { body: earlier, range: "0-39/42" },
    { body: [{ ...invoice, id: "098", invoice_number: "Oldest", due_date: "2026-01-01" }, invoice] },
  );
  const index = await readInvoiceIndex(asOrgClient(db), scope.organization_id);
  assert.equal(index.preview.length, 5);
  assert.equal(index.preview[0].reference, "Oldest");
  assert.equal(index.references.length, 42);
  assert.ok(index.references.includes("reels"));
  assert.equal(calls[1].params.get("id"), "gt.039");
  for (const c of calls) {
    assert.equal(c.path, "/rest/v1/invoices");
    assert.equal(c.params.get("organization_id"), "eq." + scope.organization_id);
    assert.equal(c.params.get("currency"), "eq.INR");
  }
});

test("a newly matching open invoice blocks a new balance, whole import and contact without blocking a private receipt", async () => {
  const collision = { body: [invoice], range: "0-0/1" };
  const { db, calls } = transport(
    collision,
    collision,
    { body: { entries: a.entries } },
    { body: [a], range: "0-0/1" },
    collision,
    { body: { entries: a.entries } },
    { body: { revision: 2 } },
  );
  assert.equal(await writeDeal(db, scope, first, 0, start, day, noLinks), false);
  assert.equal(await writeBalances(db, scope, [b, a], day), false);
  assert.equal(await writeDeal(db, scope, first, 1, permission, day, noLinks), false);
  assert.equal(
    await writeDeal(
      db,
      scope,
      first,
      1,
      { on: day, change: { type: "update", action: "receipt", source: "Credit QA", amount: 120000 } },
      day,
      noLinks,
    ),
    true,
  );
  assert.deepEqual(
    calls.filter((c) => c.method !== "GET").map((c) => c.method),
    ["PATCH"],
  );
});

test("only an eligible, unobstructed record can save new contact permission", async () => {
  const { db, calls } = transport(
    { body: { entries: a.entries } },
    { body: [a], range: "0-0/1" },
    { body: [], range: "*/0" },
    { body: { revision: 2 } },
  );
  assert.equal(await writeDeal(db, scope, first, 1, permission, day, noLinks), true);
  assert.deepEqual(calls.at(-1)?.body, { entries: [start, permission] });
});

test("copy checks reject a stale balance, changed identity, new objection or newly matching invoice", async () => {
  const winter = { id: first, entries: initial.find((row) => row.id === "winter")!.entries };
  const stop = {
    id: second,
    entries: [
      {
        ...start,
        change: {
          ...start.change,
          payer: " Aster  House ",
          opening: { ...start.change.opening, response: "object" },
        },
      },
    ],
  };
  const empty = { body: [], range: "*/0" };
  const open = { body: [winter], range: "0-0/1" };
  const verify = (db: DealDb) => canCopyDraft(db, scope, first, winter.entries.length, day, noLinks);
  const current = transport(open, empty);
  assert.equal(await verify(current.db), true);
  assert.deepEqual(
    current.calls.map((c) => c.method),
    ["GET", "GET"],
  );
  assert.equal(await verify(transport(empty).db), false);
  assert.equal(await verify(transport({ body: [winter, stop], range: "0-1/2" }).db), false);
  assert.equal(
    await verify(
      transport(open, { body: [{ ...invoice, invoice_number: "winter launch" }], range: "0-0/1" }).db,
    ),
    false,
  );
  const settled = {
    ...winter,
    entries: [
      ...winter.entries,
      { on: day, change: { type: "update", action: "receipt", source: "New credit", amount: 1500000 } },
    ],
  };
  const paid = { body: [settled], range: "0-0/1" };
  assert.equal(await verify(transport(paid).db), false);
  assert.equal(
    await canCopyDraft(transport(paid).db, scope, first, settled.entries.length, day, noLinks),
    false,
  );
});

test("an offer can be copied while under review but a linked client hold overrides it", async () => {
  const offer = {
    id: first,
    entries: [{ ...start, change: { ...start.change, opening: undefined, clientId: second } }],
  };
  const open = { body: [offer], range: "0-0/1" };
  const check = async (paused: boolean) =>
    canCopyDraft(transport(open, { body: [], range: "*/0" }).db, scope, first, 1, day, async () => [
      { id: second, name: "Studio", needsReview: false, paused },
    ]);
  assert.equal(await check(false), true);
  assert.equal(await check(true), false);
});

test("an invoice outage permits warned private intake but never permits contact or overrides a real match", async () => {
  const down = { body: { code: "PGRST205" }, status: 404 };
  const { db, calls } = transport(
    down,
    { body: { revision: 1 } },
    down,
    { body: [invoice], range: "0-0/1" },
    { body: { entries: a.entries } },
    { body: [a], range: "0-0/1" },
    down,
  );
  assert.equal(await writeDeal(db, scope, first, 0, start, day, noLinks, true), true);
  assert.equal(await writeDeal(db, scope, first, 0, start, day, noLinks), false);
  assert.equal(await writeDeal(db, scope, first, 0, start, day, noLinks, true), false);
  assert.equal(await writeDeal(db, scope, first, 1, permission, day, noLinks, true), false);
  assert.deepEqual(
    calls.filter((c) => c.method !== "GET").map((c) => c.method),
    ["POST"],
  );
  const batch = transport(down);
  await assert.rejects(writeBalances(batch.db, scope, [a], day), /complete workspace/);
  assert.deepEqual(
    batch.calls.map((c) => c.method),
    ["GET"],
  );
});
