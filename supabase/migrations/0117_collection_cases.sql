-- Shadow collections: one history per invoice, no outbound action execution.
begin;

create table if not exists public.collection_cases (
  invoice_id uuid primary key references public.invoices(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.collection_case_events (
  invoice_id uuid not null references public.collection_cases(invoice_id) on delete cascade,
  revision integer not null check (revision > 0),
  id uuid not null,
  actor_id uuid references auth.users(id) on delete set null,
  occurred_on date not null,
  evidence_ref text not null check (char_length(btrim(evidence_ref)) between 1 and 500),
  kind text not null check (kind in ('blocker_confirmed','promise_confirmed','dispute_opened','dispute_resolved','paused','resumed','contact_attempted','contact_verified')),
  blocker text check (blocker in ('unknown','missing_document','approval_pending','cash_shortfall','agency_dependency','unresponsive')),
  action text check (action in ('request_status','resolve_document','identify_approver','request_payment_plan','clarify_dependency','follow_up_commitment')),
  promise_amount numeric(14,2) check (promise_amount > 0 and promise_amount < 'Infinity'::numeric),
  promise_date date,
  promise_cash_baseline numeric(14,2) check (promise_cash_baseline >= 0 and promise_cash_baseline < 'Infinity'::numeric),
  created_at timestamptz not null default now(),
  primary key (invoice_id, revision),
  unique (invoice_id, id),
  check ((kind = 'blocker_confirmed') = (blocker is not null)),
  check ((kind = 'contact_attempted') = (action is not null)),
  check ((kind = 'promise_confirmed') = (promise_amount is not null) and
         (kind = 'promise_confirmed') = (promise_date is not null) and
         (kind = 'promise_confirmed') = (promise_cash_baseline is not null)),
  check (promise_date is null or (isfinite(promise_date) and promise_date >= occurred_on))
);

create index if not exists collection_cases_org_idx on public.collection_cases(organization_id);
alter table public.collection_cases enable row level security;
alter table public.collection_case_events enable row level security;

-- Case evidence is limited to active-org operators, not public invoice viewers.
drop policy if exists collection_cases_read on public.collection_cases;
create policy collection_cases_read on public.collection_cases for select to authenticated using (
  organization_id = (select public.current_org_id())
  and public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[])
  and exists (select 1 from public.invoices i where i.id = collection_cases.invoice_id and i.organization_id = collection_cases.organization_id)
);
drop policy if exists collection_case_events_read on public.collection_case_events;
create policy collection_case_events_read on public.collection_case_events for select to authenticated using (
  exists (select 1 from public.collection_cases c where c.invoice_id = collection_case_events.invoice_id)
);
revoke all on public.collection_cases, public.collection_case_events from public, anon, authenticated;
grant select on public.collection_cases, public.collection_case_events to authenticated;

-- The sole authenticated write entrypoint; appends and increments revision in
-- one transaction with an invoice lock. The caller cannot set org, actor,
-- event date or the observed cash baseline. An event is a human attestation,
-- not proof of payment or permission to send messages.
create or replace function public.append_collection_case_event(
  p_invoice_id uuid, p_event_id uuid, p_expected_revision integer,
  p_kind text, p_evidence_ref text, p_blocker text default null,
  p_action text default null, p_promise_amount numeric default null,
  p_promise_date date default null
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_org uuid := public.current_org_id();
  v_invoice public.invoices%rowtype;
  v_revision integer;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if v_actor is null or v_org is null or not coalesce(public.has_org_role(v_org, v_actor, array['owner','admin','member']::public.org_role[]), false) then
    raise exception 'Collection case unavailable' using errcode = '42501';
  end if;
  select * into v_invoice from public.invoices i where i.id = p_invoice_id and i.organization_id = v_org for update;
  if not found or v_invoice.status = 'draft' then
    raise exception 'Collection case unavailable' using errcode = '42501';
  end if;
  if p_event_id is null or p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'Invalid collection event' using errcode = '22023';
  end if;
  insert into public.collection_cases(invoice_id, organization_id) values (p_invoice_id, v_org) on conflict (invoice_id) do nothing;
  select c.revision into v_revision from public.collection_cases c where c.invoice_id = p_invoice_id and c.organization_id = v_org for update;
  if not found then raise exception 'Collection case unavailable' using errcode = '42501'; end if;
  -- Reject stale or duplicate submissions; callers reload the history before retrying.
  if v_revision <> p_expected_revision then raise exception 'Collection case changed' using errcode = '40001'; end if;
  if v_revision >= 1000 then raise exception 'Collection history requires archival review' using errcode = '22023'; end if;
  if v_invoice.status in ('paid','cancelled') and p_kind not in ('paused','dispute_resolved') then
    raise exception 'Invoice no longer open' using errcode = '22023';
  end if;
  insert into public.collection_case_events(invoice_id, revision, id, actor_id, occurred_on, evidence_ref, kind, blocker, action, promise_amount, promise_date, promise_cash_baseline)
  values (p_invoice_id, v_revision + 1, p_event_id, v_actor, v_today, p_evidence_ref, p_kind, p_blocker, p_action, p_promise_amount, p_promise_date,
    case when p_kind = 'promise_confirmed' then coalesce(v_invoice.payment_amount, 0) else null end);
  update public.collection_cases set revision = v_revision + 1 where invoice_id = p_invoice_id and organization_id = v_org;
  return v_revision + 1;
end $$;

revoke all on function public.append_collection_case_event(uuid,uuid,integer,text,text,text,text,numeric,date) from public, anon, authenticated;
grant execute on function public.append_collection_case_event(uuid,uuid,integer,text,text,text,text,numeric,date) to authenticated;

commit;
