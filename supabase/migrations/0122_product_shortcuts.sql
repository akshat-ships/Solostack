-- Personal navigation only. A pinned product grants no access to the product.
begin;
create table public.product_shortcuts (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  -- NULL restores default navigation. An empty array deliberately pins nothing.
  product_ids text[],
  revision integer not null default 1 check (revision > 0),
  primary key (organization_id, actor_id),
  check (product_ids is null or (
    cardinality(product_ids) <= 20 and
    coalesce(array_ndims(product_ids), 1) = 1 and
    product_ids <@ array[
      'collectant','negotiator','reviewer','invoices','collections','compliance',
      'proposals','contracts','documents','templates','clients','lead-forms',
      'questionnaires','welcome','meetings','portal','projects','time','pulse','organizations'
    ]::text[]
  ))
);
alter table public.product_shortcuts enable row level security;
revoke all on public.product_shortcuts from public, anon, authenticated;
grant select on public.product_shortcuts to authenticated;
grant insert(organization_id,actor_id,product_ids) on public.product_shortcuts to authenticated;
grant update(product_ids,revision) on public.product_shortcuts to authenticated;
create policy personal_shortcuts on public.product_shortcuts for all to authenticated using (
  actor_id = (select auth.uid())
  and organization_id = (select public.current_org_id())
  and public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member','viewer']::public.org_role[])
);
commit;
