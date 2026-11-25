-- 0114 — Deposits & milestone billing (Track 2.4)
--
-- A proposal can carry a payment schedule the client sees and agrees to:
--   * an optional deposit, invoiced the moment the client accepts;
--   * milestones (a % of the proposal subtotal, or a fixed amount), each
--     invoiced when the freelancer clicks "Invoice now";
--   * a final "balance" row that takes whatever is left, so editing the
--     proposal's line items can never make the schedule stop adding up.
--
-- Amounts are pre-GST (GST is added on each milestone invoice, same as the
-- proposal → invoice conversion). `amount` is frozen when the client accepts,
-- so later edits to the proposal can't change what they agreed to.
-- Re-runnable.

begin;

create table if not exists public.payment_milestones (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  proposal_id uuid not null references public.proposals(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  position smallint not null,
  label text not null,
  percent numeric(5,2),
  fixed_amount numeric(14,2),
  is_balance boolean not null default false,
  on_acceptance boolean not null default false,
  amount numeric(14,2),
  status text not null default 'scheduled',
  invoice_id uuid unique references public.invoices(id) on delete set null,
  invoiced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payment_milestones_status_check check (status in ('scheduled', 'invoiced', 'cancelled')),
  constraint payment_milestones_label_check check (char_length(label) between 1 and 120),
  constraint payment_milestones_position_check check (position between 0 and 11),
  constraint payment_milestones_share_check check (
    (is_balance and percent is null and fixed_amount is null)
    or (not is_balance and ((percent is not null) <> (fixed_amount is not null)))
  ),
  constraint payment_milestones_percent_check check (percent is null or (percent > 0 and percent < 100)),
  constraint payment_milestones_fixed_check check (fixed_amount is null or fixed_amount > 0),
  constraint payment_milestones_amount_check check (amount is null or amount >= 0),
  constraint payment_milestones_deposit_check check (not on_acceptance or (position = 0 and not is_balance)),
  constraint payment_milestones_invoiced_check check (status <> 'invoiced' or invoice_id is not null)
);

create unique index if not exists payment_milestones_position_uidx on public.payment_milestones (proposal_id, position);
create unique index if not exists payment_milestones_balance_uidx on public.payment_milestones (proposal_id) where is_balance;
create unique index if not exists payment_milestones_deposit_uidx on public.payment_milestones (proposal_id) where on_acceptance;
create index if not exists payment_milestones_project_idx on public.payment_milestones (project_id);

-- Org always follows the proposal (service-role inserts have no request org).
create or replace function public.payment_milestones_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select p.organization_id into new.organization_id from public.proposals p where p.id = new.proposal_id;
  end if;
  -- The milestone's invoice was deleted (on delete set null): it can be invoiced again.
  if tg_op = 'UPDATE' and old.invoice_id is not null and new.invoice_id is null and new.status = 'invoiced' then
    new.status := 'scheduled';
    new.invoiced_at := null;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists payment_milestones_before_write on public.payment_milestones;
create trigger payment_milestones_before_write
  before insert or update on public.payment_milestones
  for each row execute function public.payment_milestones_before_write();

-- An invoiced milestone can't be removed from a live schedule. Deleting the
-- whole proposal still works (cascade): the invoices themselves remain.
create or replace function public.payment_milestones_before_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.invoice_id is not null and exists (select 1 from public.proposals p where p.id = old.proposal_id) then
    raise exception 'payment_milestones: an invoiced milestone cannot be deleted' using errcode = '23514';
  end if;
  return old;
end $$;

drop trigger if exists payment_milestones_before_delete on public.payment_milestones;
create trigger payment_milestones_before_delete
  before delete on public.payment_milestones
  for each row execute function public.payment_milestones_before_delete();

alter table public.payment_milestones enable row level security;

drop policy if exists payment_milestones_select_org on public.payment_milestones;
create policy payment_milestones_select_org on public.payment_milestones
  for select to authenticated
  using (public.is_org_member(organization_id, (select auth.uid())));

drop policy if exists payment_milestones_insert_org on public.payment_milestones;
create policy payment_milestones_insert_org on public.payment_milestones
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.proposals p where p.id = proposal_id)
    and public.has_org_role(
      (select p.organization_id from public.proposals p where p.id = proposal_id),
      (select auth.uid()),
      array['owner','admin','member']::public.org_role[]
    )
  );

drop policy if exists payment_milestones_update_org on public.payment_milestones;
create policy payment_milestones_update_org on public.payment_milestones
  for update to authenticated
  using (public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]))
  with check (public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]));

drop policy if exists payment_milestones_delete_org on public.payment_milestones;
create policy payment_milestones_delete_org on public.payment_milestones
  for delete to authenticated
  using (public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]));

drop policy if exists payment_milestones_active_org_scope on public.payment_milestones;
create policy payment_milestones_active_org_scope on public.payment_milestones
  as restrictive for all to authenticated
  using (
    organization_id = (select public.current_org_id())
    or not (organization_id = any (coalesce((select public.my_org_ids()), '{}'::uuid[])))
  )
  with check (
    organization_id = (select public.current_org_id())
    or not (organization_id = any (coalesce((select public.my_org_ids()), '{}'::uuid[])))
  );

commit;
