-- Prospective measurement only. Existing cases receive no fabricated baseline.
begin;

create table if not exists public.collection_pilot_baselines (
  invoice_id uuid primary key references public.collection_cases(invoice_id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  enrolled_at timestamptz not null,
  enrolled_by uuid references auth.users(id) on delete set null,
  currency text not null,
  total_amount numeric(14,2) not null,
  credited_amount numeric(14,2) not null,
  tds_applicable boolean not null,
  tds_expected_amount numeric(14,2) not null,
  cash_received numeric(14,2) not null,
  tds_recorded numeric(14,2) not null,
  prior_payment_ids uuid[] not null,
  check (cardinality(prior_payment_ids) <= 1000)
);

alter table public.collection_pilot_baselines enable row level security;
drop policy if exists collection_pilot_baselines_read on public.collection_pilot_baselines;
create policy collection_pilot_baselines_read on public.collection_pilot_baselines for select to authenticated using (
  organization_id = (select public.current_org_id()) and
  public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]) and
  exists (select 1 from public.collection_cases c where c.invoice_id = collection_pilot_baselines.invoice_id and c.organization_id = collection_pilot_baselines.organization_id)
);
revoke all on public.collection_pilot_baselines from public, anon, authenticated;
grant select on public.collection_pilot_baselines to authenticated;

-- Enrol and capture the pre-intervention ledger snapshot in one transaction.
-- Refuse inconsistent legacy summaries, rather than silently attributing them.
create or replace function public.enroll_collection_pilot(p_invoice_id uuid, p_event_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := public.current_org_id();
  v_actor uuid := auth.uid();
  v_invoice public.invoices%rowtype;
  v_cash numeric;
  v_tds numeric;
  v_ids uuid[];
  v_bad_currency boolean;
  v_revision integer;
  v_enrolled_at timestamptz;
  v_net numeric;
  v_balance numeric;
  v_tds_expected numeric;
begin
  if v_org is null or v_actor is null or not coalesce(public.has_org_role(v_org, v_actor, array['owner','admin','member']::public.org_role[]), false) then
    raise exception 'Collection pilot unavailable' using errcode = '42501';
  end if;
  select * into v_invoice from public.invoices i where i.id = p_invoice_id and i.organization_id = v_org for update;
  if not found or v_invoice.client_id is null or v_invoice.due_date is null or v_invoice.due_date >= (now() at time zone 'Asia/Kolkata')::date or v_invoice.status not in ('sent','viewed','overdue','partially_paid') then
    raise exception 'Invoice not eligible' using errcode = '22023';
  end if;
  if exists (select 1 from public.collection_cases c where c.invoice_id = p_invoice_id) then
    raise exception 'Case already enrolled' using errcode = '40001';
  end if;
  select coalesce(sum(p.amount),0), coalesce(sum(p.tds_amount),0), coalesce(array_agg(p.id order by p.id),'{}'::uuid[]), coalesce(bool_or(p.currency is distinct from v_invoice.currency),false)
    into v_cash, v_tds, v_ids, v_bad_currency
    from public.invoice_payments p where p.invoice_id = p_invoice_id;
  if cardinality(v_ids) > 1000 or v_bad_currency or v_cash is distinct from coalesce(v_invoice.payment_amount,0) or v_tds is distinct from coalesce(v_invoice.tds_deducted_amount,0) then
    raise exception 'Invoice ledger requires reconciliation' using errcode = '22023';
  end if;
  -- Same net/TDS basis as computeSettlement; TS calculates reporting amounts
  -- from the raw frozen inputs. This guard prevents non-collectible enrolment.
  v_net := greatest(0, v_invoice.total_amount - greatest(0, coalesce(v_invoice.credited_amount,0)));
  v_balance := greatest(0, v_net - v_cash - v_tds);
  v_tds_expected := case when v_invoice.tds_applicable and v_invoice.total_amount > 0 then round(coalesce(v_invoice.tds_expected_amount,0) * v_net / v_invoice.total_amount,2) else 0 end;
  if v_balance <= 0.01 or v_balance - least(v_balance, greatest(0,v_tds_expected-v_tds)) <= 0 then
    raise exception 'Invoice has no collectible cash' using errcode = '22023';
  end if;
  v_enrolled_at := clock_timestamp();
  v_revision := public.append_collection_case_event(p_invoice_id,p_event_id,0,'blocker_confirmed','Operator enrolled this invoice in the supervised pilot.','unknown');
  insert into public.collection_pilot_baselines(invoice_id, organization_id, enrolled_at, enrolled_by, currency, total_amount, credited_amount, tds_applicable, tds_expected_amount, cash_received, tds_recorded, prior_payment_ids)
  values (p_invoice_id,v_org,v_enrolled_at,v_actor,v_invoice.currency,v_invoice.total_amount,coalesce(v_invoice.credited_amount,0),v_invoice.tds_applicable,coalesce(v_invoice.tds_expected_amount,0),v_cash,v_tds,v_ids);
  return v_revision;
end $$;

revoke all on function public.enroll_collection_pilot(uuid,uuid) from public, anon, authenticated;
grant execute on function public.enroll_collection_pilot(uuid,uuid) to authenticated;

commit;
