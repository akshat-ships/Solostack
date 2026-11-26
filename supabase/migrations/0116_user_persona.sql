-- =============================================================================
-- 0116_user_persona.sql
-- What kind of work the user does, asked on the onboarding screen.
-- Shapes navigation, the first-payment checklist and onboarding copy.
-- Null for accounts created before this existed: they keep today's layout.
-- =============================================================================

begin;

alter table public.user_profiles
  add column if not exists persona text;

alter table public.user_profiles
  drop constraint if exists user_profiles_persona_check;
alter table public.user_profiles
  add constraint user_profiles_persona_check
  check (persona is null or persona in ('freelancer', 'agency', 'creator', 'services'));

commit;
