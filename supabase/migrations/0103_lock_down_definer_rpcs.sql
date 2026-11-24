-- =============================================================================
-- 0103_lock_down_definer_rpcs.sql
--
-- SECURITY: several SECURITY DEFINER functions trusted a caller-supplied
-- p_user_id / p_portal_id and were executable by `anon` and `authenticated`
-- (Supabase's default EXECUTE grant). Because the anon key ships to every
-- browser, anyone could call them through PostgREST directly, e.g.:
--
--   claim_public_slug(<any user>, 'x')     -> turn on someone's public profile
--                                             and take their slug
--   get_user_portal_mentions(<any user>)   -> read their portal comments
--   get_reviews_for_portal(<any portal>)   -> reviewers' email addresses
--   link/unlink_project_from_portal(...)   -> modify someone else's portal
--   increment_coupon_redemption(<coupon>)  -> exhaust coupon limits
--
-- The app only ever calls these with the service-role client, so we restrict
-- EXECUTE to service_role. Helpers used inside RLS policies keep
-- `authenticated` (policies run as the caller) but lose `anon`.
--
-- Also: get_public_profile_reviews now honours public_profile_enabled.
--
-- Re-runnable.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Service-role only (all overloads)
-- -----------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'increment_coupon_redemption',
        'extract_portal_mentions',
        'get_user_portal_mentions',
        'get_reviews_for_portal',
        'can_client_review_project',
        'get_public_profile_stats',
        'get_public_portfolio',
        'get_public_profile_reviews',
        'get_reviews_for_public_profile',
        'get_public_profile',
        'check_slug_available',
        'claim_public_slug',
        'link_project_to_portal',
        'unlink_project_from_portal',
        'get_current_organization_id',
        'get_user_organizations'
      ])
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 2. RLS helpers: signed-in users only (policies call them as the caller)
-- -----------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'is_org_member',
        'has_org_role',
        'is_project_member',
        'can_view_project_costs'
      ])
  loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 3. delivery_logs.kind: add the kinds the app actually sends.
--    'review_request' was used by the app but never allowed by the 0084
--    constraint, so every "request a review" email failed at insert.
--    'org_invite' is new (team invitation emails).
-- -----------------------------------------------------------------------------
alter table public.delivery_logs drop constraint if exists delivery_logs_kind_check;
alter table public.delivery_logs add constraint delivery_logs_kind_check
  check (kind in (
    'invoice_sent','invoice_reminder','invoice_viewed','invoice_paid',
    'contract_sent','contract_signed','contract_declined',
    'proposal_sent',
    'welcome_document_sent','welcome_document_acknowledged',
    'portal_invite','portal_digest','portal_update','portal_meeting',
    'portal_file',
    'questionnaire_sent','questionnaire_completed',
    'meeting_reminder',
    'subscription_renewal',
    'review_request',
    'org_invite',
    'custom'
  ));

-- -----------------------------------------------------------------------------
-- 4. Public reviews only for profiles the owner has made public
-- -----------------------------------------------------------------------------
create or replace function public.get_public_profile_reviews(
  p_user_id uuid,
  p_limit int default 10
) returns table (
  id uuid,
  portal_id uuid,
  project_id uuid,
  rating smallint,
  title text,
  body text,
  created_at timestamptz,
  project_name text,
  client_name text
) language plpgsql security definer set search_path = public as $$
begin
  return query
  select
    pr.id,
    pr.portal_id,
    pr.project_id,
    pr.rating,
    pr.title,
    pr.body,
    pr.created_at,
    p.name as project_name,
    coalesce(up.full_name, up.business_name, 'Client') as client_name
  from public.portal_reviews pr
  join public.portals po on po.id = pr.portal_id
  join public.projects p on p.id = pr.project_id
  join public.user_profiles up on up.id = pr.author_id
  join public.user_profiles owner_profile on owner_profile.id = po.owner_user_id
  where po.owner_user_id = p_user_id
    and owner_profile.public_profile_enabled = true
  order by pr.created_at desc
  limit p_limit;
end
$$;

-- CREATE OR REPLACE keeps existing grants, but re-assert them in case this
-- function was first created here.
revoke all on function public.get_public_profile_reviews(uuid, int) from public, anon, authenticated;
grant execute on function public.get_public_profile_reviews(uuid, int) to service_role;

commit;
