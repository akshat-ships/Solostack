-- Minimal prospective enrolment denominator, independent of case deletion.
-- No payer, user, document, ledger or contact data is retained here.
begin;

create table if not exists public.collection_pilot_cohort (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid unique references public.collection_pilot_baselines(invoice_id) on delete set null,
  enrolled_at timestamptz not null,
  currency text not null,
  initial_cash numeric(14,2) not null check (initial_cash >= 0 and initial_cash < 'Infinity'::numeric)
);
create index if not exists collection_pilot_cohort_org_idx on public.collection_pilot_cohort(organization_id, enrolled_at);
alter table public.collection_pilot_cohort enable row level security;
drop policy if exists collection_pilot_cohort_read on public.collection_pilot_cohort;
create policy collection_pilot_cohort_read on public.collection_pilot_cohort for select to authenticated using (
  organization_id = (select public.current_org_id()) and
  public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[])
);
revoke all on public.collection_pilot_cohort from public, anon, authenticated;
grant select on public.collection_pilot_cohort to authenticated;

-- The original denominator is derived once from the frozen baseline; same
-- rounding and expected-TDS calculation as the enrolment guard / TS settlement.
create or replace function public.collection_pilot_initial_cash(b public.collection_pilot_baselines)
returns numeric language sql immutable set search_path = '' as $$
  with net as (select greatest(0, (b).total_amount - greatest(0,(b).credited_amount)) as amount),
  amounts as (select greatest(0, amount-(b).cash_received-(b).tds_recorded) as balance,
    case when (b).tds_applicable and (b).total_amount > 0 then round((b).tds_expected_amount*amount/(b).total_amount,2) else 0 end as expected_tds from net)
  select case when balance <= 0.01 then 0 else greatest(0,balance-least(balance,greatest(0,expected_tds-(b).tds_recorded))) end from amounts;
$$;
revoke all on function public.collection_pilot_initial_cash(public.collection_pilot_baselines) from public, anon, authenticated;

create or replace function public.capture_collection_pilot_cohort()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.collection_pilot_cohort(organization_id, invoice_id, enrolled_at, currency, initial_cash)
  values (new.organization_id,new.invoice_id,new.enrolled_at,new.currency,public.collection_pilot_initial_cash(new));
  return new;
end $$;
revoke all on function public.capture_collection_pilot_cohort() from public, anon, authenticated;
drop trigger if exists capture_collection_pilot_cohort on public.collection_pilot_baselines;
create trigger capture_collection_pilot_cohort after insert on public.collection_pilot_baselines
for each row execute function public.capture_collection_pilot_cohort();

-- Existing prospective baselines can be copied, not reconstructed. Previously
-- deleted cases are not known and no claim of complete pre-migration coverage is made.
insert into public.collection_pilot_cohort(organization_id, invoice_id, enrolled_at, currency, initial_cash)
select b.organization_id,b.invoice_id,b.enrolled_at,b.currency,public.collection_pilot_initial_cash(b)
from public.collection_pilot_baselines b on conflict (invoice_id) do nothing;

commit;
