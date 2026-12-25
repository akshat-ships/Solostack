-- What backs up each claim, checked by the server before Collectant writes to anyone.
-- People can read their own check but can't write it, so nobody can approve their own claim.
begin;
alter table public.collectant_runs
  add column checked jsonb check (
    checked is null or (jsonb_typeof(checked) = 'object' and octet_length(checked::text) <= 8000)
  );
-- Every case of one person, to limit new cases and to stop after people say they don't know them.
create index collectant_runs_actor on public.collectant_runs (actor_id);
commit;
