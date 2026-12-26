import { readFile } from "node:fs/promises";
import type { PGlite } from "@electric-sql/pglite";

export const user = "11111111-1111-4111-8111-111111111111";
export const other = "22222222-2222-4222-8222-222222222222";
export const org = "33333333-3333-4333-8333-333333333333";
export const deal = "44444444-4444-4444-8444-444444444444";

export async function prepareDatabase(db: PGlite) {
  // Run the real role and organisation resolver functions against minimal fixtures.
  const orgSchema = await readFile("supabase/migrations/0098_organizations_fixed.sql", "utf8");
  const scoping = await readFile("supabase/migrations/0102_org_scoping_billing_sessions.sql", "utf8");
  const roleFunction = orgSchema.slice(
    orgSchema.indexOf("create or replace function public.has_org_role("),
    orgSchema.indexOf("create or replace function public.is_project_member("),
  );
  const resolvers = scoping.slice(
    scoping.indexOf("create or replace function public.resolve_active_org("),
    scoping.indexOf("-- 3. Org isolation"),
  );
  await db.exec(`
      create role authenticated;
      create role anon;
      create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key);
      create table public.organizations(id uuid primary key, owner_user_id uuid, created_at timestamptz default now(), deleted_at timestamptz);
      insert into auth.users values ('${user}'), ('${other}');
      insert into public.organizations(id,owner_user_id) values ('${org}','${other}'), ('${other}','${user}');
      create table public.clients(id uuid primary key,organization_id uuid);
      insert into public.clients values ('${other}','${other}'), ('${deal}','${org}');
      grant select on public.clients to authenticated;
      create type public.org_role as enum ('owner','admin','member','viewer','accountant');
      create table public.organization_members(organization_id uuid, user_id uuid, role public.org_role, joined_at timestamptz default now(), revoked_at timestamptz);
      insert into public.organization_members(organization_id,user_id,role) values
        ('${org}','${user}','member'), ('${org}','${other}','owner'), ('${other}','${user}','owner');
      create function auth.uid() returns uuid language sql as $$ select current_setting('test.actor')::uuid $$;
      grant usage on schema auth to authenticated;
      create table public.invoices(
        id uuid primary key, organization_id uuid not null, invoice_number text, currency text,
        due_date date, status text, total_amount numeric, payment_amount numeric default 0,
        credited_amount numeric default 0, tds_applicable boolean default false,
        tds_expected_amount numeric default 0, tds_deducted_amount numeric default 0
      );
      grant select on public.invoices to authenticated;
      ${roleFunction}
      ${resolvers}
      alter table public.invoices enable row level security;
      create policy sample_invoice on public.invoices for select to authenticated
        using(organization_id=public.current_org_id());
    `);
  await db.exec(await readFile("supabase/migrations/0121_private_deal_records.sql", "utf8"));
  await db.exec(await readFile("supabase/migrations/0124_collectant_plans.sql", "utf8"));
  await db.exec(await readFile("supabase/migrations/0125_collectant_runs.sql", "utf8"));
  await db.exec(await readFile("supabase/migrations/0126_collectant_checks.sql", "utf8"));
  await db.exec(await readFile("supabase/migrations/0127_ai_daily_use.sql", "utf8"));
  await db.exec(await readFile("supabase/migrations/0128_collectant_delete_and_retention.sql", "utf8"));
}
export async function indiaDay(db: PGlite) {
  return (
    await db.query<{ day: string }>(
      "select to_char(statement_timestamp() at time zone 'Asia/Kolkata','YYYY-MM-DD') as day",
    )
  ).rows[0].day;
}
