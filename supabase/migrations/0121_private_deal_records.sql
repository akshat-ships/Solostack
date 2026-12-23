-- Private commercial planning. No invoice, communication or ledger privileges.
begin;
create table public.deal_records (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  entries jsonb not null check (jsonb_typeof(entries) = 'array' and octet_length(entries::text) <= 512000),
  revision integer generated always as (jsonb_array_length(entries)) stored,
  primary key (organization_id, actor_id, id),
  check (jsonb_array_length(entries) between 1 and 300)
);
-- Prevent duplicate intake on retries or from two browser tabs.
create unique index deal_reference_per_actor on public.deal_records (
  organization_id, actor_id,
  lower(btrim(regexp_replace(entries #>> '{0,change,payer}', '[[:space:]]+', ' ', 'g'))),
  lower(btrim(regexp_replace(entries #>> '{0,change,name}', '[[:space:]]+', ' ', 'g')))
);
alter table public.deal_records enable row level security;
revoke all on public.deal_records from public, anon, authenticated;
grant select, insert on public.deal_records to authenticated;
grant update(entries) on public.deal_records to authenticated;
create policy own_deals on public.deal_records for all to authenticated using (
  actor_id = (select auth.uid()) and organization_id = (select public.current_org_id())
  and public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[])
);
create function public.guard_deal_append() returns trigger language plpgsql set search_path = '' as $$
declare
  latest jsonb := new.entries -> -1;
  event jsonb := latest -> 'change';
  kind text := event ->> 'type';
  action_name text := coalesce(event ->> 'action', '');
  opening jsonb := case when kind = 'start' then event -> 'opening' when kind = 'collect' then event end;
  tracked boolean;
  previous_event jsonb;
  agreed bigint;
  revised bigint;
  confirmed boolean := false;
  allowed_keys text[];
  prior_action text;
  refused boolean := false;
  contested boolean := false;
  claim_pending boolean := false;
  date_known boolean := false;
  on_pause boolean := false;
  stopped boolean := false;
  blockers constant text[] := array['unknown','approval_pending','missing_document','agency_dependency','cash_shortfall','unresponsive'];
begin
  if tg_op = 'INSERT' then
    if jsonb_array_length(new.entries) <> 1 then raise exception 'Expected opening event'; end if;
  elsif (new.entries - (-1)) is distinct from old.entries then
    raise exception 'Expected exactly one additional event';
  end if;
  if (new.entries #>> '{0,change,type}') is distinct from 'start'
    or coalesce(length(btrim(new.entries #>> '{0,change,payer}')),0) not between 1 and 160
    or coalesce(length(btrim(new.entries #>> '{0,change,name}')),0) not between 1 and 160
    or coalesce(new.entries -> -1 -> 'change' ->> 'type','') not in ('start','compare','confirm','collect','update','correct')
    or coalesce(length(btrim(new.entries -> -1 -> 'change' ->> 'source')),0) not between 1 and 160
  then raise exception 'Invalid deal record'; end if;
  if jsonb_typeof(latest -> 'on') is distinct from 'string'
    or latest ->> 'on' is distinct from to_char(statement_timestamp() at time zone 'Asia/Kolkata','YYYY-MM-DD')
    or jsonb_typeof(event -> 'source') is distinct from 'string'
    or (latest - 'on' - 'change') <> '{}'::jsonb
  then raise exception 'Invalid event date or fields'; end if;
  -- Keep the shape aligned with entrySchema. Unknown fields are rejected
  -- before an otherwise valid event can render the whole history unreadable.
  allowed_keys := case kind
    when 'start' then array['payer','name','offer','opening','clientId']
    when 'compare' then array['offer']
    when 'confirm' then array['useDraft']
    when 'collect' then array['balance','due','blocker','response']
    when 'update' then array['action','minutes','amount','date','blocker','acknowledged','stopContact']
    when 'correct' then array['target','previous','amount']
  end;
  if (event - 'type' - 'source' - allowed_keys) <> '{}'::jsonb
    or event ->> 'source' !~ '[^[:space:]]'
    or length(event ->> 'source') > 160
  then raise exception 'Invalid event fields'; end if;
  if kind = 'start' then
    if tg_op <> 'INSERT' then raise exception 'Duplicate opening event'; end if;
    if jsonb_typeof(event -> 'payer') is distinct from 'string'
      or jsonb_typeof(event -> 'name') is distinct from 'string'
      or event ->> 'name' !~ '[^[:space:]]' or event ->> 'payer' !~ '[^[:space:]]'
      or (event ? 'opening' and (jsonb_typeof(opening) <> 'object'
          or (opening - 'due' - 'blocker' - 'response') <> '{}'::jsonb))
      or (event ? 'clientId' and (event ->> 'clientId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    then raise exception 'Invalid project'; end if;
    if event ? 'clientId' then
      -- Runs as the signed-in actor. An inaccessible or cross-org client cannot
      -- be attached even if the request bypasses the page.
      if not exists (
        select 1 from public.clients c where c.id = (event ->> 'clientId')::uuid
        and c.organization_id = new.organization_id
      ) then raise exception 'Client unavailable'; end if;
    end if;
  else
    tracked := (old.entries #> '{0,change}') ? 'opening'
      or old.entries @> '[{"change":{"type":"collect"}}]'::jsonb;
    if tracked <> (kind in ('correct','update')) then raise exception 'Check tracking state'; end if;
  end if;
  if kind in ('start','compare') and (
    jsonb_typeof(event #> '{offer,fee}') is distinct from 'number'
    or (event #>> '{offer,fee}') !~ '^[0-9]{1,12}$'
    or (event #>> '{offer,fee}')::numeric not between 1 and 100000000000
    or jsonb_typeof(event #> '{offer,scope}') is distinct from 'string'
    or length(btrim(event #>> '{offer,scope}')) not between 1 and 160
    or jsonb_typeof(event #> '{offer,terms}') is distinct from 'string'
    or jsonb_typeof(event #> '{offer,usage}') is distinct from 'string'
    or event #>> '{offer,scope}' !~ '[^[:space:]]'
    or length(event #>> '{offer,usage}') > 160 or length(event #>> '{offer,terms}') > 160
    or ((event -> 'offer') - 'scope' - 'fee' - 'usage' - 'terms') <> '{}'::jsonb
  ) then raise exception 'Invalid offer'; end if;
  if opening is not null and (
    (opening ? 'response' and coalesce(opening ->> 'response','') not in ('claim','refusal','dispute','object','objectClaim'))
    or not (opening ? 'due')
    or (opening -> 'due' <> 'null'::jsonb and
        (opening ->> 'due' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (opening ->> 'due')::date is null))
    or not (coalesce(opening ->> 'blocker','') = any(blockers))
  ) then raise exception 'Invalid payment details'; end if;
  if kind in ('collect','confirm') then
    -- Only a confirmed version can cap the opening balance. An unresolved
    -- comparison always requires a fresh decision, even after a past sign-off.
    for previous_event in select value -> 'change' from jsonb_array_elements(old.entries) loop
      case previous_event ->> 'type'
        when 'start' then agreed := (previous_event #>> '{offer,fee}')::bigint;
        when 'compare' then
          revised := (previous_event #>> '{offer,fee}')::bigint;
          confirmed := false;
        when 'confirm' then
          if (previous_event ->> 'useDraft')::boolean then agreed := revised; end if;
          revised := null;
          confirmed := true;
        else raise exception 'Unexpected event before agreement';
      end case;
    end loop;
    if kind = 'confirm' and (jsonb_typeof(event -> 'useDraft') is distinct from 'boolean'
      or ((event ->> 'useDraft')::boolean and revised is null))
    then raise exception 'Invalid agreement version'; end if;
    if kind = 'collect' and (not confirmed or jsonb_typeof(event -> 'balance') is distinct from 'number'
      or event ->> 'balance' !~ '^[0-9]{1,12}$' or (event ->> 'balance')::numeric not between 1 and agreed)
    then raise exception 'Check agreed balance'; end if;
  end if;
  if kind = 'update' and (
    action_name not in ('deduction','confirmDeduction','removeDeduction','receipt','dateConfirmed','claim','upstream','clear','promise','reconcile',
      'authorize','object','objectClaim','pause','resume','dispute','accepted','resolve','refusal',
      'changed','blocker','sent','delivery','position','reviewLater','recommit')
    or (action_name not in ('dispute','position') and (event ? 'amount') <> (action_name in ('receipt','promise','refusal','accepted','deduction','recommit')))
    or (action_name = 'dispute' and event ? 'acknowledged' and not event ? 'amount')
    or (event ? 'stopContact' and (action_name not in ('refusal','dispute') or event -> 'stopContact' <> 'true'::jsonb))
    or (event ? 'acknowledged' and (action_name not in ('dispute','position','refusal')
        or jsonb_typeof(event -> 'acknowledged') <> 'number'
        or event ->> 'acknowledged' !~ '^[0-9]{1,12}$'
        or (event ->> 'acknowledged')::numeric not between 1 and 100000000000))
    or (event ? 'minutes' and (action_name <> 'sent' or jsonb_typeof(event -> 'minutes') <> 'number'
        or event ->> 'minutes' !~ '^[0-9]{1,4}$' or (event ->> 'minutes')::numeric not between 1 and 1440))
    or (event ? 'date') <> (action_name in ('promise','dateConfirmed','recommit','reviewLater'))
    or (event ? 'blocker') <> (action_name = 'blocker')
    or (action_name = 'blocker' and not (coalesce(event ->> 'blocker','') = any(blockers)))
    or (event ? 'date' and (jsonb_typeof(event -> 'date') <> 'string'
        or event ->> 'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (event ->> 'date')::date is null
        or (action_name = 'reviewLater' and (event ->> 'date') <= (latest ->> 'on'))
        or (action_name in ('promise','recommit') and (event ->> 'date') < (latest ->> 'on'))))
  ) then raise exception 'Invalid payment update'; end if;
  if kind = 'correct' and (
    jsonb_typeof(event -> 'target') is distinct from 'number'
    or event ->> 'target' !~ '^[0-9]{1,3}$' or (event ->> 'target')::numeric not between 2 and jsonb_array_length(old.entries)
    or jsonb_typeof(event -> 'previous') is distinct from 'number'
    or event ->> 'previous' !~ '^[0-9]{1,12}$' or (event ->> 'previous')::numeric not between 1 and 100000000000
  ) then raise exception 'Check the current credit before correcting it'; end if;
  -- Derive holds from the append-only history. The client cannot self-certify
  -- that a refusal is open, or turn a pending claim into a new promise.
  if kind = 'update' and (event ? 'stopContact' or action_name in ('position','reviewLater','recommit')
      or (action_name = 'refusal' and event ? 'acknowledged')) then
    for previous_event in
      select item -> 'change' from jsonb_array_elements(old.entries) with ordinality as e(item, position_no)
        order by position_no
    loop
      prior_action := coalesce(previous_event ->> 'action', previous_event ->> 'response',
                               previous_event #>> '{opening,response}');
      if prior_action in ('object','objectClaim') or previous_event ? 'stopContact' then stopped := true; end if;
      if prior_action = 'refusal' then refused := true;
      elsif prior_action in ('changed','recommit') then refused := false;
      elsif prior_action = 'dispute' then contested := true;
      elsif prior_action = 'resolve' then contested := false;
      elsif prior_action in ('claim','objectClaim') then claim_pending := true;
      elsif prior_action = 'clear' then claim_pending := false;
      elsif prior_action in ('pause','deduction','confirmDeduction','removeDeduction') then on_pause := true;
      elsif prior_action = 'resume' then on_pause := false;
      end if;
      if prior_action = 'dateConfirmed' or previous_event ->> 'due' is not null
         or previous_event #>> '{opening,due}' is not null then date_known := true; end if;
    end loop;
    if (action_name = 'position' and ((contested <> (event ? 'amount'))
        or (not contested and (not refused or not event ? 'acknowledged'))))
      or (event ? 'stopContact' and (stopped or (action_name = 'dispute' and contested) or (action_name = 'refusal' and refused)))
      or (action_name = 'refusal' and event ? 'acknowledged' and contested)
      or (action_name = 'reviewLater' and (not (refused or contested) or claim_pending or on_pause))
      or (action_name = 'recommit' and (not refused or contested or claim_pending or on_pause or not date_known))
    then raise exception 'Check current payer position'; end if;
  end if;
  if kind = 'update' and action_name in ('authorize','sent','recommit') then
    -- Actor-private, using the same payer-name or client match as the desk.
    -- A transfer claim can include an objection at intake or in a later reply.
    if exists (
      select 1 from public.deal_records d
      where d.organization_id = new.organization_id and d.actor_id = new.actor_id
        and (lower(btrim(regexp_replace(d.entries #>> '{0,change,payer}', '[[:space:]]+', ' ', 'g'))) =
             lower(btrim(regexp_replace(new.entries #>> '{0,change,payer}', '[[:space:]]+', ' ', 'g')))
          or (d.entries #>> '{0,change,clientId}') = (new.entries #>> '{0,change,clientId}'))
        and exists (
          select 1 from jsonb_array_elements(d.entries) e
          where e #>> '{change,opening,response}' in ('object','objectClaim')
             or e #>> '{change,response}' in ('object','objectClaim')
             or e #>> '{change,action}' in ('object','objectClaim')
             or e #> '{change,stopContact}' = 'true'::jsonb
        )
    ) then raise exception 'Contact objection recorded'; end if;
    if action_name = 'sent' and not old.entries @> '[{"change":{"action":"authorize"}}]'::jsonb
    then raise exception 'No contact permission'; end if;
  end if;
  if kind = 'correct' or (kind = 'update' and event ? 'amount') then
    if jsonb_typeof(event -> 'amount') is distinct from 'number'
      or event ->> 'amount' !~ '^[0-9]{1,12}$'
      or (event ->> 'amount')::numeric > 100000000000
      or (kind <> 'correct' and (event ->> 'amount')::numeric = 0)
    then raise exception 'Invalid payment amount'; end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_deal_append() from public, anon, authenticated;
create trigger deal_append before insert or update on public.deal_records
for each row execute function public.guard_deal_append();
-- A unique reference must survive concurrent writes to different deal rows.
-- This projection is rebuilt by the trigger in the same transaction as an append.
create table public.deal_active_credits (
  organization_id uuid not null,
  actor_id uuid not null,
  deal_id uuid not null,
  entry_no integer not null,
  reference_key text not null check (length(reference_key) between 1 and 480),
  amount bigint not null check (amount between 1 and 100000000000),
  primary key (organization_id, actor_id, deal_id, entry_no),
  constraint deal_credit_reference unique (organization_id, actor_id, reference_key),
  foreign key (organization_id, actor_id, deal_id)
    references public.deal_records (organization_id, actor_id, id) on delete cascade
);
alter table public.deal_active_credits enable row level security;
revoke all on public.deal_active_credits from public, anon, authenticated;

create function public.track_deal_credit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  event jsonb := new.entries -> -1 -> 'change';
  new_amount bigint;
  ceiling_minor bigint;
  credited numeric;
  outstanding numeric;
  deduction_event jsonb;
  deducted bigint := 0;
  reported bigint := 0;
begin
  if event ->> 'type' = 'update' and event ->> 'action' = 'receipt' then
    insert into public.deal_active_credits values (
      new.organization_id, new.actor_id, new.id, new.revision,
      lower(btrim(regexp_replace(event ->> 'source', '[[:space:]]+', ' ', 'g'))),
      (event ->> 'amount')::bigint
    );
  elsif event ->> 'type' = 'correct' then
    new_amount := (event ->> 'amount')::bigint;
    if new_amount = 0 then
      delete from public.deal_active_credits
        where organization_id = new.organization_id and actor_id = new.actor_id
          and deal_id = new.id and entry_no = (event ->> 'target')::integer
          and amount = (event ->> 'previous')::bigint;
    else
      update public.deal_active_credits set amount = new_amount
        where organization_id = new.organization_id and actor_id = new.actor_id
          and deal_id = new.id and entry_no = (event ->> 'target')::integer
          and amount = (event ->> 'previous')::bigint and amount <> new_amount;
    end if;
    if not found then raise exception 'Check the current credit before correcting it'; end if;
  end if;
  if event ->> 'action' in ('receipt','deduction','confirmDeduction','dispute','position','refusal','reviewLater','recommit') or event ->> 'type' = 'correct' then
    if new.entries #> '{0,change,opening}' is not null then
      ceiling_minor := (new.entries #>> '{0,change,offer,fee}')::bigint;
    else
      select (value #>> '{change,balance}')::bigint into strict ceiling_minor
        from jsonb_array_elements(new.entries) where value #>> '{change,type}' = 'collect';
    end if;
    select coalesce(sum(amount),0) into credited from public.deal_active_credits
      where organization_id = new.organization_id and actor_id = new.actor_id and deal_id = new.id;
    -- A reported deduction is not money. Only the later confirmation
    -- reduces the amount that can still be recorded as cash.
    for deduction_event in
      select item -> 'change' from jsonb_array_elements(new.entries) with ordinality as e(item, position_no)
        where item #>> '{change,action}' in ('deduction','confirmDeduction','removeDeduction')
        order by position_no
    loop
      case deduction_event ->> 'action'
        when 'deduction' then reported := (deduction_event ->> 'amount')::bigint;
        when 'confirmDeduction' then
          if reported = 0 or deducted > 0 then raise exception 'Check reported deduction'; end if;
          deducted := reported;
        when 'removeDeduction' then deducted := 0; reported := 0;
      end case;
    end loop;
    if deducted > 0 and event ->> 'type' = 'correct' then raise exception 'Remove deduction before correction'; end if;
    if event ->> 'action' in ('deduction','confirmDeduction') and (credited = 0 or credited + reported > ceiling_minor)
    then raise exception 'Check reported deduction'; end if;
    if ceiling_minor is null or credited + deducted > ceiling_minor then raise exception 'Credits exceed opening balance'; end if;
    outstanding := ceiling_minor - credited - deducted;
    -- A payer can acknowledge and refuse the same money. Only a dispute
    -- partitions the balance into separate disputed and acknowledged amounts.
    if event ->> 'action' in ('position','dispute','refusal','reviewLater','recommit') and (
      outstanding <= 0
      or (event ->> 'action' in ('position','dispute') and
        coalesce((event ->> 'amount')::numeric,0) + coalesce((event ->> 'acknowledged')::numeric,0) > outstanding)
      or (event ->> 'action' = 'refusal' and
        greatest((event ->> 'amount')::numeric,(event ->> 'acknowledged')::numeric) > outstanding)
      or (event ->> 'action' = 'recommit' and (event ->> 'amount')::numeric <> outstanding)
    ) then raise exception 'Check amounts against open balance'; end if;
  end if;
  return new;
end $$;
revoke all on function public.track_deal_credit() from public, anon, authenticated;
create trigger track_deal_credit after update on public.deal_records
for each row execute function public.track_deal_credit();
commit;
