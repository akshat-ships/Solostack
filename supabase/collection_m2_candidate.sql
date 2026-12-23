-- ISOLATED DATABASE REHEARSAL ONLY. Not a deployable migration.
-- Run collection_m2_preflight.sql first; review all output and verify backup.
-- This draft takes locks on native invoices, so do not run on production.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- Invoice-first lock order follows existing RPCs; bounded lock acquisition.
lock table public.invoices in share row exclusive mode;
lock table public.collection_cases, public.collection_case_events,
  public.collection_review_receipts, public.collection_pilot_baselines,
  public.collection_pilot_cohort in access exclusive mode;

do $$ begin
  if (select count(*) from supabase_migrations.schema_migrations where version in ('0117','0118','0119','0120')) <> 4 then
    raise exception 'M2 requires migrations 0117–0120';
  end if;
  if exists (select 1 from public.collection_cases c join public.invoices i on i.id = c.invoice_id where i.organization_id is distinct from c.organization_id)
     or exists (select 1 from public.collection_review_receipts r join public.collection_cases c on c.invoice_id = r.invoice_id where r.organization_id is distinct from c.organization_id or r.case_revision > c.revision)
     or exists (select 1 from public.collection_pilot_baselines b join public.collection_cases c on c.invoice_id = b.invoice_id where b.organization_id is distinct from c.organization_id)
     or exists (select 1 from public.collection_pilot_baselines b left join public.collection_pilot_cohort h on h.invoice_id = b.invoice_id where h.id is null)
     or exists (select 1 from public.collection_pilot_cohort h join public.collection_pilot_baselines b on b.invoice_id = h.invoice_id where h.organization_id is distinct from b.organization_id or h.currency is distinct from b.currency or h.enrolled_at is distinct from b.enrolled_at or h.initial_cash is distinct from public.collection_pilot_initial_cash(b))
     or exists (select 1 from public.collection_cases c left join lateral (select count(*) as n, max(revision) as last_revision from public.collection_case_events e where e.invoice_id = c.invoice_id) e on true where e.n <> c.revision or coalesce(e.last_revision,0) <> c.revision) then
    raise exception 'M2 structural preflight failed';
  end if;
end $$;

-- Snapshot only within the transaction. Do not export evidence payloads.
create temporary table m2_original_rows on commit drop as
select 'case'::text as kind, to_jsonb(c) as payload from public.collection_cases c
union all select 'event', to_jsonb(e) from public.collection_case_events e
union all select 'receipt', to_jsonb(r) from public.collection_review_receipts r
union all select 'baseline', to_jsonb(b) from public.collection_pilot_baselines b
union all select 'cohort', to_jsonb(h) from public.collection_pilot_cohort h;

-- Scoped FK prevents later workspace reassignment of collected invoices.
-- Review parent-index cost and any legitimate transfer requirement before release.
alter table public.invoices add constraint collection_m2_invoice_org_unique unique (id, organization_id);
create table public.collection_receivables (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  source_kind text not null default 'native_invoice' check (source_kind = 'native_invoice'),
  native_invoice_id uuid not null unique,
  created_at timestamptz not null default now(),
  unique (id, organization_id, native_invoice_id),
  foreign key (native_invoice_id, organization_id) references public.invoices(id, organization_id) on delete cascade
);
alter table public.collection_receivables enable row level security;
revoke all on public.collection_receivables from public, anon, authenticated, service_role;

alter table public.collection_cases add column case_id uuid, add column receivable_id uuid;
alter table public.collection_case_events add column case_id uuid;
alter table public.collection_review_receipts add column case_id uuid;
alter table public.collection_pilot_baselines add column case_id uuid;
alter table public.collection_pilot_cohort add column case_id uuid;

insert into public.collection_receivables(organization_id, native_invoice_id, created_at)
select organization_id, invoice_id, created_at from public.collection_cases;
update public.collection_cases c set case_id = c.invoice_id, receivable_id = r.id
from public.collection_receivables r where r.native_invoice_id = c.invoice_id and r.organization_id = c.organization_id;
update public.collection_case_events set case_id = invoice_id;
update public.collection_review_receipts set case_id = invoice_id;
update public.collection_pilot_baselines set case_id = invoice_id;
update public.collection_pilot_cohort set case_id = invoice_id where invoice_id is not null;

alter table public.collection_cases
  alter column case_id set not null, alter column receivable_id set not null,
  add constraint collection_m2_case_alias check (case_id = invoice_id),
  add constraint collection_m2_case_id_unique unique (case_id),
  add constraint collection_m2_case_receivable_unique unique (receivable_id),
  add constraint collection_m2_case_pair_unique unique (case_id, invoice_id),
  add constraint collection_m2_case_org_unique unique (case_id, invoice_id, organization_id),
  add constraint collection_m2_case_source_fk foreign key (receivable_id, organization_id, invoice_id)
    references public.collection_receivables(id, organization_id, native_invoice_id) deferrable initially deferred;

alter table public.collection_case_events
  alter column case_id set not null,
  add constraint collection_m2_event_alias check (case_id = invoice_id),
  add constraint collection_m2_event_revision_unique unique (case_id, revision),
  add constraint collection_m2_event_id_unique unique (case_id, id),
  add constraint collection_m2_event_case_fk foreign key (case_id, invoice_id)
    references public.collection_cases(case_id, invoice_id) deferrable initially deferred;

alter table public.collection_review_receipts
  alter column case_id set not null,
  add constraint collection_m2_receipt_alias check (case_id = invoice_id),
  add constraint collection_m2_receipt_key_unique unique (case_id, item_key),
  add constraint collection_m2_receipt_case_fk foreign key (case_id, invoice_id, organization_id)
    references public.collection_cases(case_id, invoice_id, organization_id) deferrable initially deferred;

alter table public.collection_pilot_baselines
  alter column case_id set not null,
  add constraint collection_m2_baseline_alias check (case_id = invoice_id),
  add constraint collection_m2_baseline_case_unique unique (case_id),
  add constraint collection_m2_baseline_case_fk foreign key (case_id, invoice_id, organization_id)
    references public.collection_cases(case_id, invoice_id, organization_id) deferrable initially deferred;

alter table public.collection_pilot_cohort
  add constraint collection_m2_cohort_alias check (case_id is not distinct from invoice_id),
  add constraint collection_m2_cohort_case_unique unique (case_id);

-- Old RPCs remain unchanged. Triggers fill new identities inside the existing
-- transaction; no external source creation path or new user-facing RPC.
create function public.collection_m2_bridge_case() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_source uuid; v_org uuid;
begin
  if tg_op = 'UPDATE' then
    if (new.invoice_id, new.organization_id, new.case_id, new.receivable_id)
       is distinct from (old.invoice_id, old.organization_id, old.case_id, old.receivable_id) then
      raise exception 'Collection identity is immutable';
    end if;
    return new;
  end if;
  if not exists (select 1 from public.invoices i where i.id = new.invoice_id and i.organization_id = new.organization_id) then
    raise exception 'Collection source unavailable';
  end if;
  insert into public.collection_receivables(organization_id, native_invoice_id, created_at)
  values (new.organization_id, new.invoice_id, new.created_at)
  on conflict (native_invoice_id) do nothing;
  select r.id, r.organization_id into strict v_source, v_org from public.collection_receivables r where r.native_invoice_id = new.invoice_id;
  if v_org is distinct from new.organization_id or (new.case_id is not null and new.case_id <> new.invoice_id)
     or (new.receivable_id is not null and new.receivable_id <> v_source) then
    raise exception 'Invalid collection source identity';
  end if;
  new.case_id := new.invoice_id;
  new.receivable_id := v_source;
  return new;
end $$;
revoke all on function public.collection_m2_bridge_case() from public, anon, authenticated, service_role;
create trigger collection_m2_bridge_case before insert or update on public.collection_cases
for each row execute function public.collection_m2_bridge_case();

create function public.collection_m2_bridge_child() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_case uuid; v_org uuid;
begin
  select c.case_id, c.organization_id into strict v_case, v_org from public.collection_cases c where c.invoice_id = new.invoice_id;
  if new.case_id is not null and new.case_id <> v_case then raise exception 'Invalid linked collection case'; end if;
  if tg_table_name in ('collection_review_receipts','collection_pilot_baselines') then
    if new.organization_id is distinct from v_org then raise exception 'Invalid linked collection workspace'; end if;
  end if;
  new.case_id := v_case;
  return new;
end $$;
revoke all on function public.collection_m2_bridge_child() from public, anon, authenticated, service_role;
create trigger collection_m2_bridge_event before insert on public.collection_case_events for each row execute function public.collection_m2_bridge_child();
create trigger collection_m2_bridge_receipt before insert on public.collection_review_receipts for each row execute function public.collection_m2_bridge_child();
create trigger collection_m2_bridge_baseline before insert on public.collection_pilot_baselines for each row execute function public.collection_m2_bridge_child();

create function public.collection_m2_bridge_cohort() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_case uuid; v_org uuid;
begin
  if tg_op = 'UPDATE' then
    -- The legacy FK may detach a row; never permit silently reattaching one.
    if old.invoice_id is null and new.invoice_id is not null then raise exception 'Detached cohort is immutable'; end if;
    if new.invoice_id is not null and new.invoice_id is distinct from old.invoice_id then raise exception 'Cohort source is immutable'; end if;
  end if;
  if new.invoice_id is null then new.case_id := null; return new; end if;
  select b.case_id, b.organization_id into strict v_case, v_org from public.collection_pilot_baselines b where b.invoice_id = new.invoice_id;
  if new.organization_id is distinct from v_org or (new.case_id is not null and new.case_id <> v_case) then raise exception 'Invalid linked cohort identity'; end if;
  new.case_id := v_case;
  return new;
end $$;
revoke all on function public.collection_m2_bridge_cohort() from public, anon, authenticated, service_role;
create trigger collection_m2_bridge_cohort before insert or update of invoice_id, case_id, organization_id on public.collection_pilot_cohort
for each row execute function public.collection_m2_bridge_cohort();

-- Exact parity of ALL pre-existing fields, including detached denominator rows.
create temporary table m2_after_rows on commit drop as
select 'case'::text as kind, to_jsonb(c) - 'case_id' - 'receivable_id' as payload from public.collection_cases c
union all select 'event', to_jsonb(e) - 'case_id' from public.collection_case_events e
union all select 'receipt', to_jsonb(r) - 'case_id' from public.collection_review_receipts r
union all select 'baseline', to_jsonb(b) - 'case_id' from public.collection_pilot_baselines b
union all select 'cohort', to_jsonb(h) - 'case_id' from public.collection_pilot_cohort h;

do $$ begin
  if exists ((select * from pg_temp.m2_original_rows except all select * from pg_temp.m2_after_rows)
       union all (select * from pg_temp.m2_after_rows except all select * from pg_temp.m2_original_rows)) then
    raise exception 'M2 original row parity failed';
  end if;
  if (select count(*) from public.collection_receivables) <> (select count(*) from public.collection_cases) then
    raise exception 'M2 native source count mismatch';
  end if;
  if exists (select 1 from public.collection_cases c join public.collection_receivables r on r.id = c.receivable_id
             where c.case_id <> c.invoice_id or r.native_invoice_id <> c.invoice_id or r.organization_id <> c.organization_id) then
    raise exception 'M2 native source identity mismatch';
  end if;
end $$;
set constraints all immediate;

select 'original_row_parity' as check_name, 'passed' as result
union all select 'native_source_identity', 'passed';

-- Deliberate rollback by default: validate DDL/backfill without persisting it.
-- Only a separately reviewed, versioned migration may commit these changes.
rollback;
