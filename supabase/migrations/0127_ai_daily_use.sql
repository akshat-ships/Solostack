-- How many paid AI requests each person has made today, in India's time. Only the server reads or writes it.
begin;
create table public.ai_daily_use (
  actor_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  used integer not null default 0 check (used >= 0),
  primary key (actor_id, day)
);
alter table public.ai_daily_use enable row level security;
revoke all on public.ai_daily_use from public, anon, authenticated;
grant select, insert, update, delete on public.ai_daily_use to service_role;
-- Counts one request and says whether it is still within the limit. Two at once can't both slip through.
create function public.take_ai_use(p_actor uuid, p_limit integer) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_day date := (statement_timestamp() at time zone 'Asia/Kolkata')::date;
  v_used integer;
begin
  delete from public.ai_daily_use where actor_id = p_actor and day < v_day;
  insert into public.ai_daily_use as u (actor_id, day, used) values (p_actor, v_day, 1)
  on conflict (actor_id, day) do update set used = u.used + 1 where u.used < p_limit
  returning used into v_used;
  return v_used is not null and v_used <= p_limit;
end $$;
revoke all on function public.take_ai_use(uuid, integer) from public, anon, authenticated;
grant execute on function public.take_ai_use(uuid, integer) to service_role;
commit;
