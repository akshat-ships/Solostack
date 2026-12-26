import assert from "node:assert/strict";
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { createClient } from "@supabase/supabase-js";
import type { DealDb, Scope } from "../repository";

// This is a test transport, not a REST server. No listeners or credentials.
// Only the specific request shapes sent by the Deals repository are supported.
// Parameterised statements run as the request's authenticated fixture actor.
function equal(params: URLSearchParams, key: string) {
  const value = params.get(key);
  assert.ok(value?.startsWith("eq."), "missing equality for " + key);
  return value!.slice(3);
}
async function query(tx: Transaction, request: Request) {
  const { pathname, searchParams: p } = new URL(request.url);
  if (pathname === "/rest/v1/invoices") {
    assert.equal(request.method, "GET");
    assert.equal(p.get("status"), "in.(sent,viewed,overdue,partially_paid)");
    return (
      await tx.query(
        `select id,invoice_number,to_char(due_date,'YYYY-MM-DD') as due_date,
          currency,status,total_amount::float,payment_amount::float,credited_amount::float,
          tds_applicable,tds_expected_amount::float,tds_deducted_amount::float from public.invoices
          where organization_id=$1 and currency=$2 and status in ('sent','viewed','overdue','partially_paid')
          and ($3::uuid is null or id>$3) order by id`,
        [equal(p, "organization_id"), equal(p, "currency"), cursor(p)],
      )
    ).rows;
  }
  if (pathname === "/rest/v1/collectant_plans") {
    const body = request.method === "GET" ? null : await request.json();
    if (request.method === "POST")
      return (
        await tx.query(
          `insert into public.collectant_plans (organization_id,actor_id,deal_id,plan,status)
          values ($1,$2,$3,$4::jsonb,$5) returning revision`,
          [body.organization_id, body.actor_id, body.deal_id, JSON.stringify(body.plan), body.status],
        )
      ).rows;
    const mine = [equal(p, "organization_id"), equal(p, "actor_id")];
    if (request.method === "GET")
      return (
        await tx.query(
          `select deal_id,plan,status,revision from public.collectant_plans
          where organization_id=$1 and actor_id=$2`,
          mine,
        )
      ).rows;
    assert.equal(request.method, "PATCH");
    return (
      await tx.query(
        `update public.collectant_plans set plan=$5::jsonb, status=$6
        where organization_id=$1 and actor_id=$2 and deal_id=$3 and revision=$4 returning revision`,
        [...mine, equal(p, "deal_id"), equal(p, "revision"), JSON.stringify(body.plan), body.status],
      )
    ).rows;
  }
  if (pathname === "/rest/v1/collectant_runs") return runs(tx, request, p);
  if (pathname === "/rest/v1/collectant_past") {
    assert.equal(request.method, "GET");
    return (
      await tx.query(
        `select deal_id,address,said,to_char(on_day,'YYYY-MM-DD') as on_day
        from public.collectant_past where actor_id=$1`,
        [equal(p, "actor_id")],
      )
    ).rows;
  }
  assert.equal(pathname, "/rest/v1/deal_records");
  if (request.method === "POST") {
    const body = await request.json();
    const batch = Array.isArray(body);
    assert.equal(p.get("select"), batch ? "id" : "revision");
    const { rows } = await tx.query<{ id: string; revision: number }>(
      `insert into public.deal_records (id, actor_id, organization_id, entries)
      select id,actor_id,organization_id,entries from jsonb_to_recordset($1::jsonb)
      as source(id uuid,actor_id uuid,organization_id uuid,entries jsonb) returning id,revision`,
      [JSON.stringify(batch ? body : [body])],
    );
    return rows.map((r) => (batch ? { id: r.id } : { revision: r.revision }));
  }
  const scope = [equal(p, "organization_id"), equal(p, "actor_id")];
  if (request.method === "GET" && !p.has("revision")) {
    assert.equal(p.get("select"), "id,entries");
    return (
      await tx.query(
        `select id,entries from public.deal_records where organization_id=$1 and actor_id=$2
      and ($3::uuid is null or id>$3) order by id`,
        [...scope, cursor(p)],
      )
    ).rows;
  }
  const args = [...scope, equal(p, "id"), equal(p, "revision")];
  if (request.method === "GET") {
    assert.equal(p.get("select"), "entries");
    return (
      await tx.query(
        "select entries from public.deal_records where organization_id=$1 and actor_id=$2 and id=$3 and revision=$4",
        args,
      )
    ).rows;
  }
  if (request.method === "DELETE")
    return (
      await tx.query(
        "delete from public.deal_records where organization_id=$1 and actor_id=$2 and id=$3 and revision=$4 returning id",
        args,
      )
    ).rows;
  assert.equal(request.method, "PATCH");
  assert.equal(p.get("select"), "revision");
  const body = await request.json();
  return (
    await tx.query(
      "update public.deal_records set entries=$5::jsonb where organization_id=$1 and actor_id=$2 and id=$3 and revision=$4 returning revision",
      [...args, JSON.stringify(body.entries)],
    )
  ).rows;
}

async function runs(tx: Transaction, request: Request, p: URLSearchParams) {
  const body = request.method === "GET" ? null : await request.json();
  if (request.method === "POST")
    return (
      await tx.query(
        `insert into public.collectant_runs (organization_id,actor_id,deal_id,settings,state)
        values ($1,$2,$3,$4::jsonb,$5) returning revision`,
        [body.organization_id, body.actor_id, body.deal_id, JSON.stringify(body.settings), body.state],
      )
    ).rows;
  if (request.method === "GET")
    return (
      await tx.query(
        `select deal_id,token,state,settings,mails,asks,to_char(next_on,'YYYY-MM-DD') as next_on,checked,revision
        from public.collectant_runs
        where ($1::uuid is null or organization_id=$1) and actor_id=$2 and ($3::uuid is null or deal_id=$3)`,
        [
          p.has("organization_id") ? equal(p, "organization_id") : null,
          equal(p, "actor_id"),
          p.has("deal_id") ? equal(p, "deal_id") : null,
        ],
      )
    ).rows;
  assert.equal(request.method, "PATCH");
  const mine = [equal(p, "organization_id"), equal(p, "actor_id")];
  const casts: Record<string, string> = {
    settings: "::jsonb",
    mails: "::jsonb",
    asks: "::jsonb",
    checked: "::jsonb",
    state: "",
    next_on: "::date",
  };
  const keys = Object.keys(body);
  assert.ok(keys.every((k) => k in casts));
  const set = keys.map((k, i) => k + "=$" + (i + 5) + casts[k]).join(",");
  return (
    await tx.query(
      "update public.collectant_runs set " +
        set +
        " where organization_id=$1 and actor_id=$2 and deal_id=$3 and ($4::int is null or revision=$4) returning revision",
      [
        ...mine,
        equal(p, "deal_id"),
        p.has("revision") ? equal(p, "revision") : null,
        ...keys.map((k) => (casts[k] === "::jsonb" ? JSON.stringify(body[k]) : body[k])),
      ],
    )
  ).rows;
}

function cursor(p: URLSearchParams) {
  assert.equal(p.get("order"), "id.asc");
  const after = p.get("id");
  if (!after) return null;
  assert.ok(after.startsWith("gt."));
  return after.slice(3);
}

export function testClient(
  db: PGlite,
  session: Scope,
  role: "authenticated" | "service_role" = "authenticated",
) {
  const headers = { "x-organization-id": session.organization_id };
  const errors: unknown[] = [];
  const dbClient = createClient("http://localhost:54321", "fixture", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers,
      fetch: async (url, init) => {
        const request = new Request(url, init);
        try {
          const rows = await db.transaction(async (tx) => {
            await tx.exec("set local role " + role);
            await tx.query(
              "select set_config('test.actor',$1,true),set_config('request.headers',$2,true)",
              [
                session.actor_id,
                JSON.stringify({ "x-organization-id": request.headers.get("x-organization-id") }),
              ],
            );
            return query(tx, request);
          });
          if (request.headers.get("accept")?.includes("vnd.pgrst.object")) {
            if (rows.length !== 1) return Response.json({ code: "PGRST116" }, { status: 406 });
            return Response.json(rows[0]);
          }
          // Deliberately cap the page at two to exercise the cursor loop.
          const limit = new URL(request.url).searchParams.get("limit");
          const data = limit ? rows.slice(0, Math.min(Number(limit), 2)) : rows;
          const count = request.headers.get("prefer")?.includes("count=exact") ? rows.length : "*";
          return Response.json(data, {
            headers: { "Content-Range": (data.length ? "0-" + (data.length - 1) : "*") + "/" + count },
          });
        } catch (err) {
          const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
          if (!["23505", "42501", "P0001"].includes(code)) errors.push(err);
          return Response.json({ code }, { status: code === "23505" ? 409 : 400 });
        }
      },
    },
  });
  return { client: dbClient as unknown as DealDb, errors };
}
