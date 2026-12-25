-- Collectant following up one approved case by email, with every message and question in order.
-- Private to the person who owns the case. Nothing is sent unless they switch it on.
begin;
create table public.collectant_runs (
  organization_id uuid not null,
  actor_id uuid not null,
  deal_id uuid not null,
  -- The private part of this case's reply address.
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  state text not null default 'on' check (state in ('on', 'off')),
  settings jsonb not null check (jsonb_typeof(settings) = 'object' and octet_length(settings::text) <= 16000),
  mails jsonb not null default '[]' check (jsonb_typeof(mails) = 'array' and octet_length(mails::text) <= 400000),
  asks jsonb not null default '[]' check (jsonb_typeof(asks) = 'array' and octet_length(asks::text) <= 64000),
  next_on date default current_date,
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (organization_id, actor_id, deal_id),
  foreign key (organization_id, actor_id, deal_id)
    references public.collectant_plans (organization_id, actor_id, deal_id) on delete cascade
);
create index collectant_runs_due on public.collectant_runs (next_on) where state = 'on';
alter table public.collectant_runs enable row level security;
revoke all on public.collectant_runs from public, anon, authenticated;
grant select on public.collectant_runs to authenticated;
-- People switch it on or off and answer questions. Only the server adds messages.
grant insert (organization_id, actor_id, deal_id, settings, state) on public.collectant_runs to authenticated;
grant update (settings, state, asks, next_on) on public.collectant_runs to authenticated;
grant select, update on public.collectant_runs to service_role;
create policy own_runs on public.collectant_runs for all to authenticated using (
  actor_id = (select auth.uid()) and organization_id = (select public.current_org_id())
  and public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[])
);
-- The number moves with every change, so a reply and a scheduled run can't overwrite each other.
create function public.bump_collectant_run() returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.bump_collectant_run() from public, anon, authenticated;
create trigger bump_collectant_run before update on public.collectant_runs
  for each row execute function public.bump_collectant_run();
commit;
