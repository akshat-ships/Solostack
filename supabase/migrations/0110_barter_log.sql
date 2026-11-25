-- 0110 — Barter log (Track 1.7)
--
-- Creators and freelancers often get paid in kind: products to keep, trips,
-- services, vouchers. Two rules make that taxable:
--
--   * Income tax: a benefit kept is income at fair value. A business giving
--     benefits worth more than ₹20,000 to one person in a year must ensure
--     10% TDS (old s. 194R, now s. 393(1) Table Sl. 8(iv), Income-tax Act 2025).
--     Products returned after the shoot are not a benefit.
--   * GST: product-for-promotion is a barter — two supplies. A registered
--     creator invoices the promotional service at open market value (CGST
--     Rule 27).
--
-- barter_deals is a working log (editable, deletable — not a tax document).
-- invoice_id links the GST invoice raised for the promotional service.
-- Re-runnable.

begin;

create table if not exists public.barter_deals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  brand_name text not null,
  received_on date not null,
  kind text not null default 'product',
  description text not null,
  deliverables text,
  -- Open market value in INR, excluding GST.
  fair_value numeric(14,2) not null,
  kept boolean not null default true,
  returned_on date,
  -- TDS the brand deducted/paid on the benefit, if they told you.
  tds_amount numeric(14,2) not null default 0,
  invoice_id uuid references public.invoices(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint barter_deals_kind_check check (kind in ('product', 'service', 'travel', 'voucher', 'event', 'other')),
  constraint barter_deals_value_check check (fair_value >= 0 and tds_amount >= 0),
  constraint barter_deals_text_check check (
    char_length(brand_name) between 1 and 160 and char_length(description) between 1 and 500
  )
);

create index if not exists barter_deals_org_date_idx on public.barter_deals (organization_id, received_on);
create index if not exists barter_deals_client_idx on public.barter_deals (client_id);

drop trigger if exists set_org_id_on_insert on public.barter_deals;
create trigger set_org_id_on_insert
  before insert on public.barter_deals
  for each row execute function public.set_organization_id_on_insert();

alter table public.barter_deals enable row level security;

drop policy if exists barter_deals_select_org on public.barter_deals;
create policy barter_deals_select_org on public.barter_deals
  for select to authenticated
  using (public.is_org_member(organization_id, (select auth.uid())));

drop policy if exists barter_deals_insert_org on public.barter_deals;
create policy barter_deals_insert_org on public.barter_deals
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[])
  );

drop policy if exists barter_deals_update_org on public.barter_deals;
create policy barter_deals_update_org on public.barter_deals
  for update to authenticated
  using (public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]))
  with check (public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]));

drop policy if exists barter_deals_delete_org on public.barter_deals;
create policy barter_deals_delete_org on public.barter_deals
  for delete to authenticated
  using (public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]));

drop policy if exists barter_deals_active_org_scope on public.barter_deals;
create policy barter_deals_active_org_scope on public.barter_deals
  as restrictive for all to authenticated
  using (
    organization_id = (select public.current_org_id())
    or not (organization_id = any (coalesce((select public.my_org_ids()), '{}'::uuid[])))
  )
  with check (
    organization_id = (select public.current_org_id())
    or not (organization_id = any (coalesce((select public.my_org_ids()), '{}'::uuid[])))
  );

drop trigger if exists barter_deals_set_updated_at on public.barter_deals;
create or replace function public.barter_deals_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger barter_deals_set_updated_at
  before update on public.barter_deals
  for each row execute function public.barter_deals_touch();

commit;
