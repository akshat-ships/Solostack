-- One follow-up plan per Collectant case, approved by its creator.
-- Private to the person who made it, like the case itself. Sends nothing.
begin;
create table public.collectant_plans (
  organization_id uuid not null,
  actor_id uuid not null,
  deal_id uuid not null,
  plan jsonb not null check (jsonb_typeof(plan) = 'object' and octet_length(plan::text) <= 64000),
  status text not null check (status in ('approved', 'stopped')),
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (organization_id, actor_id, deal_id),
  foreign key (organization_id, actor_id, deal_id)
    references public.deal_records (organization_id, actor_id, id) on delete cascade
);
alter table public.collectant_plans enable row level security;
revoke all on public.collectant_plans from public, anon, authenticated;
grant select on public.collectant_plans to authenticated;
grant insert (organization_id, actor_id, deal_id, plan, status) on public.collectant_plans to authenticated;
grant update (plan, status) on public.collectant_plans to authenticated;
create policy own_plans on public.collectant_plans for all to authenticated using (
  actor_id = (select auth.uid()) and organization_id = (select public.current_org_id())
  and public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[])
);
-- The number moves with every change, so two open tabs can't overwrite each other.
create function public.bump_collectant_plan() returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.bump_collectant_plan() from public, anon, authenticated;
create trigger bump_collectant_plan before update on public.collectant_plans
  for each row execute function public.bump_collectant_plan();
commit;
