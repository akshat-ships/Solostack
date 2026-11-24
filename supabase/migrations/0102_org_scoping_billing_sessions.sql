-- =============================================================================
-- 0102_org_scoping_billing_sessions.sql
--
-- Completes the org-first architecture from 0098–0101:
--
--   1. SECURITY: drop contracts_public_token_read (re-added by 0100; 0015 had
--      removed it because it let the anon role read every tokenised contract).
--   2. Active-organization resolver used by RLS, triggers and the app:
--        resolve_active_org(user, requested) -> requested org if the user is an
--        active member, else the user's personal (oldest owned) org.
--      The server passes the requested org in the `x-organization-id` request
--      header; PostgREST exposes it via current_setting('request.headers').
--   3. Org isolation: one RESTRICTIVE policy per org table. If a user reaches a
--      row through org membership, that row must belong to the ACTIVE org.
--      Rows reached through other policies (portal clients, public tokens) are
--      unaffected because those users are not members of the row's org.
--   4. Inserts: set_organization_id_on_insert now uses the active org.
--   5. Notifications are per-user again (0100 made them readable/deletable by
--      every member of the org).
--   6. Billing: workspace_subscription() returns the active org owner's
--      subscription, so plan gates apply per workspace.
--   7. Invoice numbering: one counter per org (owner's numbering settings),
--      advanced atomically.
--   8. revoke_user_sessions(): service-role-only session revocation.
--
-- Re-runnable: CREATE OR REPLACE / DROP ... IF EXISTS throughout.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. SECURITY: anon must not be able to list tokenised contracts.
--    Public signing pages read through the service-role client.
-- -----------------------------------------------------------------------------
drop policy if exists contracts_public_token_read on public.contracts;

-- -----------------------------------------------------------------------------
-- 2. Active organization resolution
-- -----------------------------------------------------------------------------

-- Core resolver. Not exposed to API roles directly.
create or replace function public.resolve_active_org(p_user uuid, p_requested uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  if p_user is null then
    return null;
  end if;

  if p_requested is not null then
    select om.organization_id into v_org
    from public.organization_members om
    join public.organizations o on o.id = om.organization_id
    where om.organization_id = p_requested
      and om.user_id = p_user
      and om.joined_at is not null
      and om.revoked_at is null
      and o.deleted_at is null;
    if v_org is not null then
      return v_org;
    end if;
  end if;

  -- Personal org = the oldest org the user owns (created at signup by 0099).
  select o.id into v_org
  from public.organizations o
  where o.owner_user_id = p_user
    and o.deleted_at is null
  order by o.created_at asc
  limit 1;

  if v_org is not null then
    return v_org;
  end if;

  -- No owned org: fall back to the oldest active membership.
  select om.organization_id into v_org
  from public.organization_members om
  join public.organizations o on o.id = om.organization_id
  where om.user_id = p_user
    and om.joined_at is not null
    and om.revoked_at is null
    and o.deleted_at is null
  order by om.joined_at asc
  limit 1;

  return v_org;
end $$;

revoke all on function public.resolve_active_org(uuid, uuid) from public, anon, authenticated;

-- Org id requested by the server via the x-organization-id header (or null).
create or replace function public.requested_org_id()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_raw text;
begin
  v_raw := nullif(current_setting('request.headers', true), '')::json ->> 'x-organization-id';
  if v_raw ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return v_raw::uuid;
  end if;
  return null;
exception when others then
  return null;
end $$;

-- Active org for the current request. Used inside RLS policies and triggers.
create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select public.resolve_active_org((select auth.uid()), public.requested_org_id());
$$;

-- Orgs the current user has EVER joined (revoked memberships included).
-- Used by the restrictive scope policy: rows in any of these orgs are visible
-- only while that org is active — and a revoked org can never be active, so a
-- removed member loses access even to rows they created themselves.
create or replace function public.my_org_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(om.organization_id), '{}'::uuid[])
  from public.organization_members om
  where om.user_id = (select auth.uid())
    and om.joined_at is not null;
$$;

-- App-facing RPC: validate a requested org (e.g. from the org cookie).
create or replace function public.my_active_org(p_requested uuid default null)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select public.resolve_active_org((select auth.uid()), p_requested);
$$;

revoke all on function public.requested_org_id() from public, anon;
revoke all on function public.current_org_id() from public, anon;
revoke all on function public.my_org_ids() from public, anon;
revoke all on function public.my_active_org(uuid) from public, anon;
grant execute on function public.requested_org_id() to authenticated, service_role;
grant execute on function public.current_org_id() to authenticated, service_role;
grant execute on function public.my_org_ids() to authenticated, service_role;
grant execute on function public.my_active_org(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Org isolation: restrictive policy per org-scoped table
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'clients','projects','invoices','invoice_items','contracts','files',
    'portals','time_entries','proposals','document_templates',
    'welcome_documents','lead_forms','recurring_invoices','meetings',
    'questionnaires','project_costs','project_members'
  ]
  loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = t and column_name = 'organization_id'
    ) then
      execute format('drop policy if exists %I on public.%I', t || '_active_org_scope', t);
      execute format(
        'create policy %I on public.%I as restrictive for all to authenticated
           using (
             organization_id = (select public.current_org_id())
             or not (organization_id = any (coalesce((select public.my_org_ids()), ''{}''::uuid[])))
           )
           with check (
             organization_id = (select public.current_org_id())
             or not (organization_id = any (coalesce((select public.my_org_ids()), ''{}''::uuid[])))
           )',
        t || '_active_org_scope', t
      );
    end if;
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Insert trigger: use the active org
-- -----------------------------------------------------------------------------
create or replace function public.set_organization_id_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  -- invoice_items always belong to their parent invoice's org.
  if new.organization_id is null and tg_table_name = 'invoice_items' then
    select i.organization_id into new.organization_id
    from public.invoices i
    where i.id = (to_jsonb(new) ->> 'invoice_id')::uuid;
  end if;

  -- Authenticated request: the active org (validated membership).
  if new.organization_id is null then
    new.organization_id := public.current_org_id();
  end if;

  -- Service-role / background jobs: the row owner's personal org.
  if new.organization_id is null then
    v_user_id := (to_jsonb(new) ->> 'user_id')::uuid;
    if v_user_id is not null then
      new.organization_id := public.resolve_active_org(v_user_id, null);
    end if;
  end if;

  return new;
end $$;

-- activity_events.organization_id was added in 0101, after 0100 attached this
-- trigger, so activity never got an org and the org Activity Log stayed empty.
drop trigger if exists set_org_id_on_insert on public.activity_events;
create trigger set_org_id_on_insert
  before insert on public.activity_events
  for each row execute function public.set_organization_id_on_insert();

-- Backfill: existing activity goes to the actor's personal org.
update public.activity_events ae
   set organization_id = public.resolve_active_org(ae.user_id, null)
 where ae.organization_id is null;

-- -----------------------------------------------------------------------------
-- 5. Notifications are per-user
-- -----------------------------------------------------------------------------
drop policy if exists notifications_select_org on public.notifications;
drop policy if exists notifications_update_org on public.notifications;
drop policy if exists notifications_delete_org on public.notifications;
drop policy if exists notifications_select_own on public.notifications;
drop policy if exists notifications_update_own on public.notifications;
drop policy if exists notifications_delete_own on public.notifications;

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 6. Workspace subscription: the active org owner's plan
-- -----------------------------------------------------------------------------
create or replace function public.workspace_subscription()
returns setof public.subscriptions
language sql
stable
security definer
set search_path = ''
as $$
  select s.*
  from public.subscriptions s
  where s.user_id = coalesce(
    (select o.owner_user_id
       from public.organizations o
      where o.id = public.current_org_id()
        and o.deleted_at is null),
    (select auth.uid())
  )
  limit 1;
$$;

revoke all on function public.workspace_subscription() from public, anon;
grant execute on function public.workspace_subscription() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 7. Invoice numbering per organization
--    The org's numbering settings live on the owner's user_profiles row
--    (the existing Settings > Invoice page), so personal orgs behave exactly
--    as before and every member of a team org shares one sequence.
-- -----------------------------------------------------------------------------

-- Internal: may the caller use org p_org's numbering? Service role always may.
create or replace function public.can_number_invoices(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select auth.jwt()) ->> 'role', '') = 'service_role'
    or exists (
      select 1 from public.organization_members om
      where om.organization_id = p_org
        and om.user_id = (select auth.uid())
        and om.joined_at is not null
        and om.revoked_at is null
        and om.role in ('owner', 'admin', 'member')
    );
$$;

revoke all on function public.can_number_invoices(uuid) from public, anon, authenticated;

create or replace function public.org_invoice_numbering(p_org uuid default null)
returns table (prefix text, next_number integer, padding integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org uuid := coalesce(p_org, public.current_org_id());
begin
  if v_org is null or not public.can_number_invoices(v_org) then
    raise exception 'not allowed to read invoice numbering for this organization'
      using errcode = '42501';
  end if;

  return query
  select
    coalesce(p.invoice_prefix, 'INV-')::text,
    coalesce(p.invoice_next_number, 1)::integer,
    coalesce(p.invoice_number_padding, 4)::integer
  from public.organizations o
  join public.user_profiles p on p.id = o.owner_user_id
  where o.id = v_org;
end $$;

-- Advance the org counter past p_used. Monotonic: never moves backwards, so
-- concurrent creates can't reset it.
create or replace function public.advance_org_invoice_counter(p_used integer, p_org uuid default null)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org uuid := coalesce(p_org, public.current_org_id());
  v_next integer;
begin
  if v_org is null or not public.can_number_invoices(v_org) then
    raise exception 'not allowed to update invoice numbering for this organization'
      using errcode = '42501';
  end if;

  update public.user_profiles p
     set invoice_next_number = greatest(coalesce(p.invoice_next_number, 1), p_used + 1)
    from public.organizations o
   where o.id = v_org
     and p.id = o.owner_user_id
  returning p.invoice_next_number into v_next;

  return v_next;
end $$;

revoke all on function public.org_invoice_numbering(uuid) from public, anon;
revoke all on function public.advance_org_invoice_counter(integer, uuid) from public, anon;
grant execute on function public.org_invoice_numbering(uuid) to authenticated, service_role;
grant execute on function public.advance_org_invoice_counter(integer, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 8. Session revocation (service role only)
--    Deleting sessions + refresh tokens stops token refresh immediately; an
--    already-issued access token stays valid until it expires (JWT expiry,
--    1 hour by default).
-- -----------------------------------------------------------------------------
create or replace function public.revoke_user_sessions(p_user_ids uuid[])
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from auth.refresh_tokens
   where user_id = any (select unnest(p_user_ids)::text);

  delete from auth.sessions
   where user_id = any (p_user_ids);
  get diagnostics v_count = row_count;

  return v_count;
end $$;

revoke all on function public.revoke_user_sessions(uuid[]) from public, anon, authenticated;
grant execute on function public.revoke_user_sessions(uuid[]) to service_role;

commit;
