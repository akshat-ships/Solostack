-- People can delete their own cases, and the words of old emails are removed after a set time.
-- A client who said no is still remembered after a delete, but only as a scrambled address.
begin;
create table public.collectant_past (
  actor_id uuid not null references auth.users (id) on delete cascade,
  deal_id uuid not null,
  address text not null check (length(address) = 64),
  said text not null check (said in ('stop', 'denies', 'wrote')),
  on_day date not null default current_date,
  primary key (actor_id, deal_id, address, said)
);
-- Server only. Someone who could clear this could write again to a person who asked them to stop.
alter table public.collectant_past enable row level security;
revoke all on public.collectant_past from public, anon, authenticated;
grant select on public.collectant_past to service_role;

-- The same person behind small changes to an address: capitals, "+tags" and Gmail's dots.
create function public.collectant_address(p_email text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(
    case when site in ('gmail.com', 'googlemail.com') then replace(name, '.', '') else name end || '@' || site,
    'UTF8')), 'hex')
  from (select split_part(split_part(lower(btrim(p_email)), '@', 1), '+', 1) as name,
               split_part(lower(btrim(p_email)), '@', 2) as site) as parts
$$;
revoke all on function public.collectant_address(text) from public, anon, authenticated;

create function public.remember_collectant_case() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- When the whole account is being deleted, nothing is kept.
  if not exists (select 1 from auth.users where id = old.actor_id) then return old; end if;
  insert into public.collectant_past (actor_id, deal_id, address, said)
  select distinct old.actor_id, old.deal_id, public.collectant_address(who.email), k.kind
    from jsonb_array_elements(old.mails) as m
    cross join lateral jsonb_array_elements_text(coalesce(m #> '{reading,kinds}', '[]')) as k(kind)
    cross join lateral (values (m ->> 'from'), (old.settings ->> 'email')) as who(email)
    where m ->> 'dir' = 'in' and k.kind in ('stop', 'denies') and who.email like '%@%'
  on conflict do nothing;
  -- Someone was written to and never answered, so deleting doesn't make room for another stranger.
  if old.mails @> '[{"dir":"out"}]' and not old.mails @> '[{"dir":"in"}]' then
    insert into public.collectant_past (actor_id, deal_id, address, said)
    values (old.actor_id, old.deal_id, public.collectant_address(old.settings ->> 'email'), 'wrote')
    on conflict do nothing;
  end if;
  return old;
end $$;
revoke all on function public.remember_collectant_case() from public, anon, authenticated;
create trigger remember_collectant_case before delete on public.collectant_runs
  for each row execute function public.remember_collectant_case();

-- The existing policy already limits this to a person's own cases in their current workspace.
-- The plan, the emails and the recorded credits go with the case.
grant delete on public.deal_records to authenticated;

-- Removes the words of emails older than the given day. The case, its dates and its balance stay.
create function public.trim_collectant_mails(p_before date) returns integer
language plpgsql set search_path = '' as $$
declare
  v_count integer;
begin
  update public.collectant_runs as r set
    mails = (
      select jsonb_agg(
        case when (m ->> 'on')::date < p_before
          then (case when m ? 'reading' then jsonb_set(m, '{reading,contact}', 'null') else m end)
            - 'draft' || '{"text":""}'
          else m end order by n)
      from jsonb_array_elements(r.mails) with ordinality as e(m, n)),
    asks = coalesce((
      select jsonb_agg(
        case when a ->> 'id' = 'wordless' and a ? 'answer' and (a ->> 'on')::date < p_before
          then a || '{"answer":""}' else a end order by n)
      from jsonb_array_elements(r.asks) with ordinality as e(a, n)), '[]')
  where exists (
    select 1 from jsonb_array_elements(r.mails) as m
    where (m ->> 'on')::date < p_before and m ->> 'text' <> '');
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.trim_collectant_mails(date) from public, anon, authenticated;
grant execute on function public.trim_collectant_mails(date) to service_role;
commit;
