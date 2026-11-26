-- =============================================================================
-- 0115_personal_org_fix.sql
-- Every new signup gets a personal workspace again.
--
-- Bug: 0098 defined public.create_personal_organization() as a TRIGGER
-- function (no arguments). 0099's handle_new_auth_user() called it as
-- create_personal_organization(new) — a signature that doesn't exist — and
-- caught `undefined_function` silently. 0100 backfilled the users who
-- existed then, so the bug only showed for signups after it: they finished
-- onboarding and were dropped on "Create organization — set up a workspace
-- for your team", a dead end for a solo freelancer.
--
-- Fix:
--   1. public.ensure_personal_organization(user_id) — idempotent; returns
--      the user's workspace, creating one only if they own none and belong
--      to none (an invited team member keeps the team's workspace).
--   2. handle_new_auth_user() calls it correctly.
--   3. Backfill everyone currently stranded.
-- The app also calls (1) as a safety net (requireOnboarded), so a future
-- trigger failure can never strand a user again.
-- =============================================================================

begin;

create or replace function public.ensure_personal_organization(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_name text;
  v_slug text;
begin
  if p_user_id is null then
    return null;
  end if;

  -- Serialise per user so two concurrent requests can't create two.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 115));

  select o.id into v_org
  from public.organizations o
  where o.owner_user_id = p_user_id and o.deleted_at is null
  order by o.created_at asc
  limit 1;
  if v_org is not null then
    return v_org;
  end if;

  select om.organization_id into v_org
  from public.organization_members om
  join public.organizations o on o.id = om.organization_id
  where om.user_id = p_user_id
    and om.joined_at is not null
    and om.revoked_at is null
    and o.deleted_at is null
  order by om.joined_at asc
  limit 1;
  if v_org is not null then
    return v_org;
  end if;

  select coalesce(
           nullif(trim(up.business_name), ''),
           nullif(trim(up.legal_name), ''),
           nullif(trim(up.full_name), ''),
           nullif(split_part(coalesce(up.email, u.email, ''), '@', 1), ''),
           'My'
         )
  into v_name
  from auth.users u
  left join public.user_profiles up on up.id = u.id
  where u.id = p_user_id;

  if v_name is null then
    return null; -- no such auth user
  end if;

  v_slug := regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g');
  v_slug := regexp_replace(v_slug, '^-+|-+$', '', 'g');
  if v_slug = '' then
    v_slug := 'user';
  end if;
  v_slug := left(v_slug, 40) || '-' || substr(replace(p_user_id::text, '-', ''), 1, 8);

  insert into public.organizations (name, slug, owner_user_id)
  values (
    case when v_name = 'My' then 'My workspace' else v_name || '''s workspace' end,
    v_slug,
    p_user_id
  )
  returning id into v_org;

  insert into public.organization_members (organization_id, user_id, role, joined_at)
  values (v_org, p_user_id, 'owner', now())
  on conflict (organization_id, user_id) do nothing;

  return v_org;
end $$;

revoke all on function public.ensure_personal_organization(uuid) from public, anon, authenticated;
grant execute on function public.ensure_personal_organization(uuid) to service_role;

-- Signup trigger: same body as 0099, with the workspace call fixed.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_full_name text := coalesce(
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'name',
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'User'
  );
begin
  begin
    insert into public.user_profiles (id, full_name, email)
    values (new.id, v_full_name, new.email)
    on conflict (id) do update
      set
        full_name = coalesce(excluded.full_name, public.user_profiles.full_name),
        email = excluded.email,
        updated_at = now();
  exception
    when unique_violation then
      begin
        update public.user_profiles
          set id = new.id, full_name = coalesce(v_full_name, full_name), updated_at = now()
        where email = new.email
          and not exists (select 1 from public.user_profiles existing where existing.id = new.id);
        if not found then
          update public.user_profiles
            set full_name = coalesce(v_full_name, full_name), updated_at = now()
          where id = new.id;
        end if;
      exception
        when others then
          raise warning 'handle_new_auth_user: could not repair profile for user % (%): %',
            new.id, new.email, sqlerrm;
      end;
    when others then
      raise warning 'handle_new_auth_user: could not create profile for user % (%): %',
        new.id, new.email, sqlerrm;
  end;

  begin
    insert into public.subscriptions (user_id, plan, status)
    values (new.id, 'free', 'active')
    on conflict (user_id) do nothing;
  exception
    when undefined_table then null;
    when others then
      raise warning 'handle_new_auth_user: could not provision subscription for user % (%): %',
        new.id, new.email, sqlerrm;
  end;

  begin
    perform public.ensure_personal_organization(new.id);
  exception
    when others then
      -- Never block signup; the app creates the workspace on first visit.
      raise warning 'handle_new_auth_user: could not create personal org for user % (%): %',
        new.id, new.email, sqlerrm;
  end;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Backfill: everyone with a profile but no workspace at all.
do $$
declare
  r record;
begin
  for r in
    select up.id
    from public.user_profiles up
    join auth.users u on u.id = up.id
    where not exists (
      select 1 from public.organizations o
      where o.owner_user_id = up.id and o.deleted_at is null
    )
    and not exists (
      select 1 from public.organization_members om
      join public.organizations o on o.id = om.organization_id
      where om.user_id = up.id and om.joined_at is not null and om.revoked_at is null and o.deleted_at is null
    )
  loop
    perform public.ensure_personal_organization(r.id);
  end loop;
end $$;

commit;
