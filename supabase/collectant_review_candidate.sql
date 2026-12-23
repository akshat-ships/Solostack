-- Isolated, external-only Collectant rehearsal. No native invoices or reminder writes.
begin;
create schema if not exists collectant_private;
revoke all on schema collectant_private from public, anon, authenticated;
create table collectant_private.cases (
  org uuid not null references public.organizations(id) on delete cascade,
  id text not null check (length(id) between 1 and 160),
  source_key text not null,
  payer_root text not null,
  sequence_no bigint generated always as identity,
  foreign key (org,payer_root) references collectant_private.cases(org,id),
  head integer not null check (head between 1 and 1000),
  plan_version bigint not null default 1,
  wake_on date,
  primary key (org,id), unique (org,source_key)
);
create index collectant_payer_history on collectant_private.cases(org,payer_root,sequence_no desc);
create index collectant_wake on collectant_private.cases(org,wake_on,id) where wake_on is not null;
create table collectant_private.events (
  org uuid not null, id text not null, revision integer not null, request_id text not null,
  payload jsonb not null,
  primary key (org,id,revision), unique (org,id,request_id),
  foreign key (org,id) references collectant_private.cases on delete cascade
);
create unique index collectant_message_once on collectant_private.events(org,(payload->'command'->>'reference'))
  where payload->'command'->>'type'='email_outcome';
create table collectant_private.plans (
  org uuid not null, id text not null, version bigint not null, revision integer not null,
  reason text not null check (reason in ('event','timer')),
  decided_on date not null, payload jsonb not null,
  primary key (org,id,version),
  foreign key (org,id,revision) references collectant_private.events on delete cascade
);
create table collectant_private.copy_reviews (
  org uuid not null, id text not null, revision integer not null, reviewed_on date not null,
  version integer not null check (version > 0), actor_id uuid not null,
  draft_key text not null, subject text not null, body text not null check (length(body) between 1 and 1600),
  wording text not null check (wording in ('standard','edited','owner','cutoff','thread','brief')),
  approved boolean not null, recorded_at timestamptz not null default now(),
  primary key (org,id,revision,reviewed_on,version),
  foreign key (org,id,revision) references collectant_private.events on delete cascade
);
-- Only a trusted server integration may publish source observations.
create table collectant_private.review_sources (
  org uuid not null, id text not null, version integer not null check (version > 0),
  revision integer not null, observed_on date not null, payload jsonb not null,
  primary key (org,id,version),
  foreign key (org,id,revision) references collectant_private.events on delete cascade
);
create table collectant_private.contact_reviews (
  org uuid not null, id text not null, revision integer not null, reviewed_on date not null,
  copy_version integer not null, source_version integer not null, actor_id uuid not null,
  combined boolean not null default false, proposal_key text not null, recorded_at timestamptz not null default now(),
  primary key (org,id,revision,reviewed_on,copy_version,source_version),
  foreign key (org,id,revision,reviewed_on,copy_version) references collectant_private.copy_reviews on delete cascade,
  foreign key (org,id,source_version) references collectant_private.review_sources on delete cascade
);
-- A lost provider response must never reopen the send path.
create table collectant_private.dispatches (
  org uuid not null, id text not null, revision integer not null, actor_id uuid not null,
  dispatch_id uuid not null unique default gen_random_uuid(), reviewed_on date not null,
  copy_version integer not null, source_version integer not null, proposal_key text not null,
  started_at timestamptz not null default clock_timestamp(), message_id text, outcome text,
  primary key(org,id,revision), unique(org,message_id),
  foreign key(org,id,revision,reviewed_on,copy_version,source_version)
    references collectant_private.contact_reviews on delete cascade
);
create unique index collectant_one_pending on collectant_private.dispatches(org,id) where outcome is null;
-- Retrospective totals for the first delivered email through day 14.
-- Corrections append a new version without changing case or approval revisions.
create table collectant_private.effort_reports (
  org uuid not null, id text not null, revision integer not null,
  version integer not null check (version>0), actor_id uuid not null, recorded_on date not null,
  freelancer integer check (freelancer between 0 and 21600),
  operator_minutes integer check (operator_minutes between 0 and 21600),
  manual_contacts integer check (manual_contacts between 0 and 10000),
  primary key (org,id,version),
  foreign key (org,id,revision) references collectant_private.events on delete cascade
);
create table collectant_private.mailboxes (
  org uuid not null references public.organizations(id) on delete cascade, actor_id uuid not null,
  generation uuid not null, pending text, expires_at timestamptz, claimed boolean not null default false,
  mailbox text, secret text, connection uuid, primary key(org,actor_id)
);
create table collectant_private.gmail_threads (
  org uuid not null, actor_id uuid not null, id text not null, mailbox text not null,
  thread_id text not null, sent_id text not null, primary key(org,actor_id,id),
  next_check timestamptz, lease uuid,
  unique(org,mailbox,thread_id),
  foreign key(org,actor_id) references collectant_private.mailboxes on delete cascade,
  foreign key(org,id) references collectant_private.cases on delete cascade
);
revoke all on all tables in schema collectant_private from public, anon, authenticated;

-- Only the trusted server adapter can supply actor, day, validated event and decision.
create function public.collectant_review_v1(p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  op text := p_input->>'op';
  workspace uuid := (p_input->>'org')::uuid;
  actor uuid := (p_input->>'actor')::uuid;
  key_id text := p_input->>'id';
  review_day date := (p_input->>'day')::date;
  outcome jsonb := p_input->'event'->'command';
  ev jsonb := p_input->'event';
  decision jsonb := p_input->'plan';
  wake date := (p_input->>'wake')::date;
  current_case collectant_private.cases%rowtype;
  src collectant_private.review_sources%rowtype;
  prior collectant_private.copy_reviews%rowtype;
  result jsonb;
  entry jsonb;
  box collectant_private.mailboxes%rowtype;
  dispatch collectant_private.dispatches%rowtype;
  first_on date;
  effort collectant_private.effort_reports%rowtype;
begin
  if op is null or op not in ('read','append','gmail_due','due','refresh','inbox','list','performance','gmail_begin','gmail_claim','gmail_finish','gmail_read','gmail_disconnect','gmail_bind','gmail_schedule','gmail_status','effort','record_effort','import_check','import_cases','payer_history','dispatch_status','dispatch_claim','dispatch_ack','dispatch_read','draft','review_copy','contact_check','contact_review','preview_combined','approve_combined','publish_sources') or workspace is null then
    raise exception 'Invalid request';
  end if;
  if op in ('read','append','inbox','list','performance','gmail_begin','gmail_claim','gmail_finish','gmail_read','gmail_disconnect','gmail_bind','gmail_schedule','gmail_status','effort','record_effort','import_check','import_cases','payer_history','dispatch_status','dispatch_claim','dispatch_ack','dispatch_read','draft','review_copy','contact_check','contact_review','preview_combined','approve_combined','publish_sources') then
    perform 1 from public.organization_members m join public.organizations o on o.id=m.organization_id
      where m.organization_id=workspace and m.user_id=actor and m.joined_at is not null
        and m.revoked_at is null and o.deleted_at is null and m.role in ('owner','admin','member')
      for share of m,o;
    if not found then raise exception 'Workspace unavailable'; end if;
  else
    perform 1 from public.organizations where id=workspace and deleted_at is null for share;
    if not found then raise exception 'Workspace unavailable'; end if;
  end if;
  if op='gmail_due' then
    with due as (
      select g.actor_id,g.id,b.connection,c.head,m.role
      from collectant_private.gmail_threads g
      join collectant_private.mailboxes b using(org,actor_id)
      join collectant_private.cases c using(org,id)
      join collectant_private.plans p on p.org=c.org and p.id=c.id and p.version=c.plan_version
      join public.organization_members m on m.user_id=g.actor_id and m.organization_id=g.org
      where g.org=workspace and g.next_check<=now() and p.payload->'task'->>'kind'<>'closed'
        and m.joined_at is not null and m.revoked_at is null and m.role in ('owner','admin','member')
      order by g.next_check,g.id,g.actor_id limit 5 for update of g skip locked
    ), claimed as (
      update collectant_private.gmail_threads g set lease=gen_random_uuid(),next_check=now()+interval '50 minutes'
      from due d where g.org=workspace and g.actor_id=d.actor_id and g.id=d.id
      returning g.actor_id as actor,g.id,g.sent_id as sent,g.lease,d.connection as version,d.head,d.role
    ) select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from claimed t;
    return result;
  end if;
  if op='gmail_begin' then
    insert into collectant_private.mailboxes(org,actor_id,generation,pending,expires_at)
      values(workspace,actor,gen_random_uuid(),p_input->>'challenge',clock_timestamp()+interval '10 minutes')
      on conflict(org,actor_id) do update set generation=excluded.generation,pending=excluded.pending,
        expires_at=excluded.expires_at,claimed=false;
    return 'true'::jsonb;
  end if;
  if op in ('gmail_claim','gmail_finish','gmail_read','gmail_disconnect','gmail_bind','gmail_schedule','gmail_status') then
    select * into box from collectant_private.mailboxes where org=workspace and actor_id=actor for update;
    if op='gmail_read' then
      if p_input ? 'lease' and not exists(select 1 from collectant_private.gmail_threads
        where org=workspace and actor_id=actor and id=key_id and lease=(p_input->>'lease')::uuid)
        then raise exception 'Schedule changed'; end if;
      if box.connection is null then return 'null'::jsonb; end if;
      return jsonb_build_object('mailbox',box.mailbox,'secret',box.secret,'version',box.connection);
    end if;
    if op='gmail_claim' then
      if box.pending is null or box.pending is distinct from p_input->>'challenge' or box.claimed
        or box.expires_at<=clock_timestamp() then raise exception 'Expired challenge'; end if;
      update collectant_private.mailboxes set claimed=true where org=workspace and actor_id=actor;
      return to_jsonb(box.generation);
    end if;
    if op='gmail_finish' then
      if box.claimed is not true or box.generation is distinct from (p_input->>'generation')::uuid
        or box.expires_at<=clock_timestamp() or box.pending is null then raise exception 'Authorization changed'; end if;
      delete from collectant_private.gmail_threads where org=workspace and actor_id=actor;
      update collectant_private.mailboxes set pending=null,expires_at=null,claimed=false,
        mailbox=p_input->>'mailbox',secret=p_input->>'secret',connection=box.generation
        where org=workspace and actor_id=actor;
      return 'true'::jsonb;
    end if;
    if box.connection is null or box.connection is distinct from (p_input->>'version')::uuid
      then raise exception 'Connection changed'; end if;
    if op='gmail_status' then
      return (select to_jsonb(next_check is not null) from collectant_private.gmail_threads
        where org=workspace and actor_id=actor and id=key_id and sent_id=p_input->>'sentId');
    end if;
    if op='gmail_schedule' then
      if p_input->'enabled'='true'::jsonb then
        perform 1 from collectant_private.cases c join collectant_private.plans p
          on p.org=c.org and p.id=c.id and p.version=c.plan_version
          where c.org=workspace and c.id=key_id and p.payload->'task'->>'kind'<>'closed' for share of c;
        if not found then return 'false'::jsonb; end if;
      end if;
      update collectant_private.gmail_threads set lease=null,
        next_check=case when p_input->'enabled'='true'::jsonb then now() end
        where org=workspace and actor_id=actor and id=key_id and sent_id=p_input->>'sentId'
          and (next_check is not null) is distinct from (p_input->>'enabled')::boolean;
      return to_jsonb(found);
    end if;
    if op='gmail_disconnect' then
      delete from collectant_private.mailboxes where org=workspace and actor_id=actor;
      return 'true'::jsonb;
    end if;
    if not exists (select 1 from collectant_private.events e join collectant_private.cases c using(org,id)
      where e.org=workspace and e.id=key_id and c.head=(p_input->>'expected')::integer
        and e.payload->>'actorId'=actor::text and e.payload->'command'->>'type'='email_outcome'
        and e.payload->'command'->>'status'='delivered' and e.payload->'command'->>'reference'=p_input->>'sentId')
      then raise exception 'Missing linked delivery'; end if;
    if p_input ? 'lease' then
      return to_jsonb(exists(select 1 from collectant_private.gmail_threads where org=workspace and actor_id=actor
        and id=key_id and sent_id=p_input->>'sentId' and thread_id=p_input->>'threadId' and lease=(p_input->>'lease')::uuid));
    end if;
    insert into collectant_private.gmail_threads(org,actor_id,id,mailbox,thread_id,sent_id) values(workspace,actor,key_id,box.mailbox,p_input->>'threadId',p_input->>'sentId')
      on conflict do nothing;
    return to_jsonb(exists(select 1 from collectant_private.gmail_threads where org=workspace and actor_id=actor
      and id=key_id and thread_id=p_input->>'threadId' and sent_id=p_input->>'sentId'));
  end if;
  if op='import_check' then
    return (select coalesce(jsonb_agg(c.source_key),'[]'::jsonb)
      from collectant_private.cases c where c.org=workspace
        and c.source_key in (select jsonb_array_elements_text(p_input->'sources')));
  end if;
  if op='import_cases' then
    if jsonb_typeof(p_input->'entries') is distinct from 'array'
      or jsonb_array_length(p_input->'entries') not between 1 and 100 then raise exception 'Invalid batch'; end if;
    -- Stable lock ordering for overlapping imports. Any conflict aborts the entire transaction.
    for entry in select value from jsonb_array_elements(p_input->'entries') order by value->>'source' loop
      if entry->'event'->>'kind' is distinct from 'enroll' or entry->'event'->'intake' ? 'payerRoot'
        then raise exception 'Invalid enrollment'; end if;
      result := public.collectant_review_v1(entry || jsonb_build_object('op','append','org',workspace,
        'actor',actor,'day',review_day,'expected',0));
      if result is distinct from 'true'::jsonb then raise exception 'Import conflict'; end if;
    end loop;
    return 'true'::jsonb;
  end if;
  if op='performance' then
    -- One snapshot for the workspace. Only dates, amounts, categories and counts leave SQL.
    with activity as (
      select e.id,e.revision,(e.payload->>'on')::date as logged,
        e.payload->'command'->>'type' as kind,e.payload->'command'->>'status' as status,
        (e.payload->'command'->>'amountMinor')::bigint as amount,
        (e.payload->'command'->>'replyTo')::integer as reply_to,
        (e.payload->'command'->>'copyVersion')::integer as copy_version
      from collectant_private.events e where e.org=workspace
    ), first_mail as (
      select distinct on (id) id,revision,logged,copy_version from activity
      where kind='email_outcome' and status='delivered' order by id,revision
    ), totals as (
      select a.id,count(*) as events,max(a.logged) as latest,
        count(*) filter(where a.kind is not null and a.kind not in ('email_outcome','mail_sync')) as steps,
        count(*) filter(where a.kind='email_outcome' and a.status='delivered') as deliveries,
        count(*) filter(where a.kind='email_outcome' and a.status='bounced') as bounces,
        count(distinct a.reply_to) as answers,
        count(*) filter(where a.kind='email_outcome' and a.status='delivered'
          and a.revision>m.revision and a.logged<=m.logged+14) as repeats,
        bool_or(a.reply_to=m.revision and a.logged<=m.logged+14) as first_replied,
        bool_or(a.kind='close') as closed,
        coalesce(jsonb_agg(jsonb_build_object('day',a.logged,'amount',a.amount,'revision',a.revision)
          order by a.revision) filter(where a.kind='receipt'),'[]'::jsonb) as receipts
      from activity a left join first_mail m on m.id=a.id group by a.id
    ), reviews as (
      select id,count(*) as n from (
        select id from collectant_private.copy_reviews where org=workspace
        union all select id from collectant_private.contact_reviews where org=workspace and not combined
      ) r group by id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'currency',e.payload->'intake'->>'currency','initial',e.payload->'intake'->'cashDueMinor',
      'due',e.payload->'intake'->>'dueDate','start',e.payload->>'on','latest',t.latest,
      'complete',t.events=c.head,'closed',coalesce(t.closed,false),'receipts',t.receipts,
      'steps',t.steps+coalesce(r.n,0),'delivered',t.deliveries,'bounced',t.bounces,'answered',t.answers,
      'first',case when m.id is null then null else jsonb_build_object('day',m.logged,'revision',m.revision,
        'wording',v.wording,'replied',coalesce(t.first_replied,false),'repeats',t.repeats,
        'effort',case when f.version is null then null else jsonb_build_object(
          'freelancer',f.freelancer,'operator',f.operator_minutes,'manual',f.manual_contacts) end) end
    )),'[]'::jsonb) into result
    from collectant_private.cases c
    left join collectant_private.events e on (e.org,e.id,e.revision)=(workspace,c.id,1)
    left join lateral (select * from collectant_private.effort_reports x
      where x.org=c.org and x.id=c.id order by version desc limit 1) f on true
    left join totals t on t.id=c.id left join reviews r on r.id=c.id left join first_mail m on m.id=c.id
    left join collectant_private.copy_reviews v on (v.org,v.id,v.revision,v.reviewed_on,v.version)=
      (workspace,c.id,m.revision-1,m.logged,m.copy_version) and v.approved
    where c.org=workspace;
    return result;
  end if;
  if op='payer_history' then
    select * into current_case from collectant_private.cases where org=workspace and id=key_id for share;
    if not found or current_case.head is distinct from (p_input->>'expected')::integer then
      raise exception 'Case changed';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'head',c.head,
      'events',(select jsonb_agg(e.payload order by e.revision) from collectant_private.events e
                where e.org=workspace and e.id=c.id)) order by c.sequence_no desc),'[]'::jsonb)
    into result from (select * from collectant_private.cases
      where org=workspace and payer_root=current_case.payer_root and sequence_no<current_case.sequence_no
      order by sequence_no desc limit 10) c;
    return result;
  end if;
  if op = 'list' then
    select coalesce(jsonb_agg(x.item order by x.id),'[]'::jsonb) into result from (
      select c.id,jsonb_build_object(
        'id',c.id,'payer',e.payload->'intake'->>'payer','reference',e.payload->'intake'->>'reference',
        'currency',e.payload->'intake'->>'currency','remainingMinor',p.payload->'remainingMinor',
        'kind',p.payload->'task'->>'kind','title',p.payload->'task'->>'title','reviewOn',p.payload->'task'->>'reviewOn'
      ) as item
      from collectant_private.cases c
      join collectant_private.events e on (e.org,e.id,e.revision)=(c.org,c.id,1)
      join collectant_private.plans p on (p.org,p.id,p.version)=(c.org,c.id,c.plan_version)
      where c.org=workspace and (p_input->>'after' is null or c.id>p_input->>'after')
      order by c.id limit 26
    ) x;
    return result;
  end if;
  if op = 'inbox' then
    select coalesce(jsonb_agg(x.payload order by x.due,x.id),'[]'::jsonb) into result from (
      select c.id,p.payload,(p.payload->'task'->>'reviewOn')::date as due
      from collectant_private.cases c join collectant_private.plans p
        on (p.org,p.id,p.version)=(c.org,c.id,c.plan_version)
      where c.org=workspace and p.payload->'task'->>'kind' in ('review','proposal')
      order by due,c.id limit 100
    ) x;
    return result;
  end if;
  if op <> 'read' and (review_day is null or not isfinite(review_day)) then raise exception 'Missing review day'; end if;
  if op = 'due' then
    select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'head',c.head,'version',c.plan_version,
      'due',c.wake_on,'events',(select jsonb_agg(e.payload order by e.revision)
        from collectant_private.events e where e.org=c.org and e.id=c.id)) order by c.wake_on,c.id),'[]'::jsonb)
    into result from (select * from collectant_private.cases where org=workspace and wake_on<=review_day
      and (p_input->>'afterDay' is null or (wake_on,id)>((p_input->>'afterDay')::date,p_input->>'afterId'))
      order by wake_on,id limit 20) c;
    return result;
  end if;
  if op='read' then
    select * into current_case from collectant_private.cases where org=workspace and id=key_id for share;
    if not found then return '{"headRevision":0,"events":[]}'::jsonb; end if;
    select jsonb_build_object('headRevision',coalesce(current_case.head,0),
      'events',coalesce(jsonb_agg(e.payload order by e.revision),'[]'::jsonb)) into result
      from collectant_private.events e where e.org=workspace and e.id=key_id;
    return result;
  end if;
  select * into current_case from collectant_private.cases where org=workspace and id=key_id for update;
  if op='dispatch_status' then
    return (select jsonb_build_object('mine',d.actor_id=actor,'accepted',d.message_id is not null,
      'day',d.reviewed_on,'revision',d.revision,'started',d.started_at,
      'details',case when d.actor_id=actor then jsonb_build_object('dispatchId',d.dispatch_id,
        'route',s.payload->'contact'->>'reference','contactVersion',s.payload->'contact'->>'version',
        'copyVersion',d.copy_version,'sourceVersion',d.source_version,'proposalKey',d.proposal_key,
        'subject',r.subject,'body',r.body) end)
      from collectant_private.dispatches d join collectant_private.review_sources s
        on (s.org,s.id,s.version)=(d.org,d.id,d.source_version)
      join collectant_private.copy_reviews r on (r.org,r.id,r.revision,r.reviewed_on,r.version)=
        (d.org,d.id,d.revision,d.reviewed_on,d.copy_version)
      where d.org=workspace and d.id=key_id and d.outcome is null);
  end if;
  if op in ('dispatch_ack','dispatch_read') then
    select * into dispatch from collectant_private.dispatches where org=workspace and id=key_id
      and actor_id=actor and revision=(p_input->>'expected')::integer and reviewed_on=review_day;
    if not found then raise exception 'Missing dispatch'; end if;
    if op='dispatch_read' then
      return jsonb_build_object('dispatchId',dispatch.dispatch_id,'messageId',dispatch.message_id);
    end if;
    if dispatch.dispatch_id is distinct from (p_input->>'dispatchId')::uuid or
       (dispatch.message_id is not null and dispatch.message_id is distinct from p_input->>'messageId')
       or coalesce(length(p_input->>'messageId'),0) not between 1 and 160 then raise exception 'Invalid acknowledgement'; end if;
    update collectant_private.dispatches set message_id=p_input->>'messageId' where dispatch_id=dispatch.dispatch_id;
    return 'true'::jsonb;
  end if;
  if op in ('effort','record_effort') then
    if current_case.head is null or current_case.head is distinct from (p_input->>'expected')::integer
      then raise exception 'Case changed'; end if;
    select (payload->>'on')::date into first_on from collectant_private.events
      where org=workspace and id=key_id and payload->'command'->>'type'='email_outcome'
      and payload->'command'->>'status'='delivered' order by revision limit 1;
    if first_on is null or review_day<=first_on+14 then raise exception 'Incomplete effort window'; end if;
    select * into effort from collectant_private.effort_reports where org=workspace and id=key_id
      order by version desc limit 1;
    if op='effort' then
      return jsonb_build_object('start',first_on,'end',first_on+14,'version',coalesce(effort.version,0),
        'freelancer',effort.freelancer,'operator',effort.operator_minutes,'manual',effort.manual_contacts);
    end if;
    if effort.version=(p_input->>'version')::integer+1 and effort.actor_id=actor
      and effort.revision=current_case.head and effort.recorded_on=review_day
      and effort.freelancer is not distinct from (p_input->>'freelancer')::integer
      and effort.operator_minutes is not distinct from (p_input->>'operator')::integer
      and effort.manual_contacts is not distinct from (p_input->>'manual')::integer then return 'true'::jsonb; end if;
    if coalesce(effort.version,0) is distinct from (p_input->>'version')::integer or effort.recorded_on>review_day
      then return 'false'::jsonb; end if;
    insert into collectant_private.effort_reports values(workspace,key_id,current_case.head,
      coalesce(effort.version,0)+1,actor,review_day,(p_input->>'freelancer')::integer,
      (p_input->>'operator')::integer,(p_input->>'manual')::integer);
    return 'true'::jsonb;
  end if;
  if op in ('dispatch_claim','dispatch_ack','dispatch_read','draft','review_copy','contact_check','contact_review','preview_combined','approve_combined','publish_sources') then
    if current_case.head is null or current_case.head is distinct from (p_input->>'expected')::integer then
      raise exception 'Case changed';
    end if;
    select * into prior from collectant_private.copy_reviews
      where org=workspace and id=key_id and revision=current_case.head and reviewed_on=review_day
      order by version desc limit 1;
    if op in ('dispatch_claim','contact_check','contact_review','preview_combined','approve_combined','publish_sources') then
      select * into src from collectant_private.review_sources
        where org=workspace and id=key_id order by version desc limit 1;
      if op='publish_sources' then
        if coalesce(src.version,0) is distinct from (p_input->>'sourceVersion')::integer or src.observed_on>review_day
          then return 'false'::jsonb; end if;
        -- An updated snapshot can append evidence, never erase a prior restriction.
        if exists (select 1 from jsonb_array_elements(src.payload->'evidenceEvents') with ordinality e(item,n)
          where e.item is distinct from (p_input->'sources'->'evidenceEvents'->((e.n-1)::integer)))
          then raise exception 'Evidence history changed'; end if;
        insert into collectant_private.review_sources values(workspace,key_id,coalesce(src.version,0)+1,
          current_case.head,review_day,p_input->'sources');
        return 'true'::jsonb;
      end if;
      if op in ('preview_combined','approve_combined') then
        if src.revision is distinct from current_case.head or src.observed_on is distinct from review_day then
          if op='preview_combined' then return 'null'::jsonb; end if;
          return 'false'::jsonb;
        end if;
        if op='preview_combined' then
          return jsonb_build_object('version',src.version,'sources',src.payload,'approvedKey',null,
            'events',(select jsonb_agg(e.payload order by e.revision) from collectant_private.events e
                      where e.org=workspace and e.id=key_id));
        end if;
        if src.version is distinct from (p_input->>'sourceVersion')::integer
          or (p_input->>'approved')::boolean is not true
          or (p_input->>'copyVersion')::integer is distinct from (p_input->>'version')::integer
          then return 'false'::jsonb; end if;
        if prior.approved then
          return to_jsonb(prior.version=(p_input->>'version')::integer+1 and prior.actor_id=actor
            and prior.draft_key=p_input->>'key' and prior.subject=p_input->>'subject' and prior.body=p_input->>'body'
            and exists(select 1 from collectant_private.contact_reviews r where r.combined and
              (r.org,r.id,r.revision,r.reviewed_on,r.copy_version,r.source_version,r.proposal_key,r.actor_id)=
              (workspace,key_id,current_case.head,review_day,prior.version,src.version,p_input->>'proposalKey',actor)));
        end if;
        -- Both inserts share the case lock. A failed contact insert rolls back the wording.
        if coalesce(prior.version,0) is distinct from (p_input->>'version')::integer then return 'false'::jsonb; end if;
        insert into collectant_private.copy_reviews(org,id,revision,reviewed_on,version,actor_id,draft_key,subject,body,wording,approved)
          values(workspace,key_id,current_case.head,review_day,coalesce(prior.version,0)+1,actor,
            p_input->>'key',p_input->>'subject',p_input->>'body',p_input->>'wording',true);
        insert into collectant_private.contact_reviews(org,id,revision,reviewed_on,copy_version,source_version,actor_id,proposal_key,combined)
          values(workspace,key_id,current_case.head,review_day,coalesce(prior.version,0)+1,src.version,actor,p_input->>'proposalKey',true);
        return 'true'::jsonb;
      end if;
      if prior.approved is not true or prior.version is distinct from (p_input->>'copyVersion')::integer
        or prior.draft_key is distinct from p_input->>'key' then raise exception 'Wording changed'; end if;
      if src.revision is distinct from current_case.head or src.observed_on is distinct from review_day then
        if op='contact_check' then return 'null'::jsonb; end if;
        raise exception 'Refresh sources';
      end if;
      if op='dispatch_claim' then
        if exists(select 1 from collectant_private.events e where e.org=workspace and e.id=key_id
          and e.payload->'command'->>'type'='email_outcome' and e.payload->'command'->>'status'='delivered') then
          perform 1 from collectant_private.mailboxes b join collectant_private.gmail_threads g using(org,actor_id)
            where b.org=workspace and b.actor_id=actor and b.connection=(p_input->>'checkedVersion')::uuid
              and g.id=key_id and g.sent_id=p_input->>'checkedSent' for share of b,g;
          if not found then raise exception 'Thread check required'; end if;
        end if;
        if review_day is distinct from (clock_timestamp() at time zone 'Asia/Kolkata')::date
          or src.version is distinct from (p_input->>'sourceVersion')::integer
          or src.payload->'contact'->>'reference' is distinct from p_input->>'route'
          or prior.subject is distinct from p_input->>'subject' or prior.body is distinct from p_input->>'body'
          or not exists(select 1 from collectant_private.contact_reviews r
            where (r.org,r.id,r.revision,r.reviewed_on,r.copy_version,r.source_version,r.proposal_key,r.actor_id)=
              (workspace,key_id,current_case.head,review_day,prior.version,src.version,p_input->>'proposalKey',actor))
          then raise exception 'Dispatch approval changed'; end if;
        insert into collectant_private.dispatches(org,id,revision,actor_id,reviewed_on,copy_version,source_version,proposal_key)
          values(workspace,key_id,current_case.head,actor,review_day,prior.version,src.version,p_input->>'proposalKey')
          on conflict do nothing returning * into dispatch;
        if not found then raise exception 'Dispatch already claimed'; end if;
        return jsonb_build_object('dispatchId',dispatch.dispatch_id,'contactVersion',src.payload->'contact'->>'version');
      end if;
      if op='contact_check' then
        return jsonb_build_object('version',src.version,'sources',src.payload,'approvedKey',
          (select r.proposal_key from collectant_private.contact_reviews r
           where (r.org,r.id,r.revision,r.reviewed_on,r.copy_version,r.source_version)=
             (workspace,key_id,current_case.head,review_day,prior.version,src.version)),
          'events',(select jsonb_agg(e.payload order by e.revision) from collectant_private.events e
                    where e.org=workspace and e.id=key_id));
      end if;
      if src.version is distinct from (p_input->>'sourceVersion')::integer then return 'false'::jsonb; end if;
      insert into collectant_private.contact_reviews(org,id,revision,reviewed_on,copy_version,source_version,actor_id,proposal_key)
        values(workspace,key_id,current_case.head,review_day,prior.version,src.version,actor,p_input->>'proposalKey')
        on conflict do nothing;
      return to_jsonb(exists(select 1 from collectant_private.contact_reviews r
        where (r.org,r.id,r.revision,r.reviewed_on,r.copy_version,r.source_version,r.proposal_key,r.actor_id)=
          (workspace,key_id,current_case.head,review_day,prior.version,src.version,p_input->>'proposalKey',actor)));
    end if;
    if op='draft' then
      if prior.version is null then return 'null'::jsonb; end if;
      return jsonb_build_object('key',prior.draft_key,'version',prior.version,'body',prior.body,'approved',prior.approved);
    end if;
    if prior.version=(p_input->>'version')::integer+1 and prior.actor_id=actor and prior.draft_key=p_input->>'key'
      and prior.body=p_input->>'body' and prior.approved=(p_input->>'approved')::boolean then return 'true'::jsonb; end if;
    if coalesce(prior.version,0) is distinct from (p_input->>'version')::integer then return 'false'::jsonb; end if;
    -- Approved text is immutable until explicitly withdrawn.
    if prior.approved and prior.draft_key=p_input->>'key' and
      ((p_input->>'approved')::boolean or prior.body is distinct from p_input->>'body') then return 'false'::jsonb; end if;
    insert into collectant_private.copy_reviews(org,id,revision,reviewed_on,version,actor_id,draft_key,subject,body,wording,approved)
      values(workspace,key_id,current_case.head,review_day,coalesce(prior.version,0)+1,actor,
        p_input->>'key',p_input->>'subject',p_input->>'body',p_input->>'wording',(p_input->>'approved')::boolean);
    return 'true'::jsonb;
  end if;
  if op='refresh' then
    if current_case.head is distinct from (p_input->>'head')::integer or
       current_case.plan_version is distinct from (p_input->>'version')::bigint or
       current_case.wake_on is null or current_case.wake_on > review_day or
       current_case.wake_on is distinct from (p_input->>'due')::date then return 'false'::jsonb; end if;
    update collectant_private.cases set plan_version=plan_version+1,wake_on=wake
      where org=workspace and id=key_id returning * into current_case;
  else
    if coalesce(current_case.head,0) is distinct from (p_input->>'expected')::integer then return 'false'::jsonb; end if;
    if ev->>'organizationId' is distinct from workspace::text or ev->>'caseId' is distinct from key_id
       or ev->>'actorId' is distinct from actor::text or ev->>'on' is distinct from review_day::text
       or (ev->>'revision')::integer is distinct from coalesce(current_case.head,0)+1
       or (ev->'command'->>'type') in ('approve','complete') then raise exception 'Invalid case event'; end if;
    if outcome->>'type'='mail_sync' and p_input ? 'mailboxVersion' then
      perform 1 from collectant_private.mailboxes b join collectant_private.gmail_threads g using(org,actor_id)
        where b.org=workspace and b.actor_id=actor and b.connection=(p_input->>'mailboxVersion')::uuid
          and g.id=key_id and g.thread_id=p_input->>'threadId' and g.sent_id=p_input->>'sentId'
          and (not (p_input ? 'lease') or g.lease=(p_input->>'lease')::uuid)
        for share of b,g;
      if not found then raise exception 'Connection changed'; end if;
    end if;
    if outcome->>'type'='email_outcome' then
      select * into dispatch from collectant_private.dispatches d where d.org=workspace and d.id=key_id and d.outcome is null;
      if found then
        if dispatch.message_id is distinct from outcome->>'reference' or dispatch.actor_id<>actor
          or dispatch.revision<>current_case.head or dispatch.reviewed_on<>review_day
          or dispatch.copy_version is distinct from (outcome->>'copyVersion')::integer
          or dispatch.source_version is distinct from (outcome->>'sourceVersion')::integer
          or dispatch.proposal_key is distinct from outcome->>'proposalKey'
          or (outcome->>'occurredAt')::timestamptz < date_trunc('milliseconds',dispatch.started_at)
          then raise exception 'Dispatch receipt mismatch'; end if;
        update collectant_private.dispatches set outcome=ev->'command'->>'status' where dispatch_id=dispatch.dispatch_id;
      end if;
      -- All review and source writers share this case lock. Check again after planning.
      select * into prior from collectant_private.copy_reviews where org=workspace and id=key_id
        and revision=current_case.head and reviewed_on=review_day order by version desc limit 1;
      select * into src from collectant_private.review_sources where org=workspace and id=key_id order by version desc limit 1;
      if prior.approved is not true or prior.version is distinct from (outcome->>'copyVersion')::integer
        or src.version is distinct from (outcome->>'sourceVersion')::integer
        or src.observed_on is distinct from review_day or src.revision is distinct from current_case.head
        or src.payload->'contact'->>'reference' is distinct from outcome->>'route'
        or not exists (select 1 from collectant_private.contact_reviews r
          where (r.org,r.id,r.revision,r.reviewed_on,r.copy_version,r.source_version,r.proposal_key,r.actor_id)=
            (workspace,key_id,current_case.head,review_day,prior.version,src.version,outcome->>'proposalKey',actor)
          and (outcome->>'occurredAt')::timestamptz between date_trunc('milliseconds',r.recorded_at) and clock_timestamp()
          and ((outcome->>'occurredAt')::timestamptz at time zone 'Asia/Kolkata')::date=review_day)
        then raise exception 'Email outcome requires current approval'; end if;
    end if;
    if current_case.head is null then
      if ev->>'kind' is distinct from 'enroll' then raise exception 'Missing enrollment'; end if;
      if ev->'intake' ? 'payerRoot' and not exists (
        select 1 from collectant_private.cases c join collectant_private.events e
          on (e.org,e.id,e.revision)=(c.org,c.id,1)
        where c.org=workspace and c.id=ev->'intake'->>'payerRoot' and c.payer_root=c.id
          and e.payload->'intake'->>'payer'=ev->'intake'->>'payer'
      ) then raise exception 'Invalid payer link'; end if;
      insert into collectant_private.cases(org,id,head,source_key,wake_on,payer_root)
        values(workspace,key_id,1,p_input->>'source',wake,coalesce(ev->'intake'->>'payerRoot',key_id)) on conflict(org,id) do nothing returning * into current_case;
      if not found then return 'false'::jsonb; end if;
    else
      if ev->>'kind' is distinct from 'command' then raise exception 'Already enrolled'; end if;
      update collectant_private.cases set head=head+1,plan_version=plan_version+1,wake_on=wake
        where org=workspace and id=key_id returning * into current_case;
    end if;
    insert into collectant_private.events values(workspace,key_id,current_case.head,ev->>'requestId',ev);
  end if;
  if decision->>'caseId' is distinct from key_id or (decision->>'revision')::integer is distinct from current_case.head
     or decision->>'asOf' is distinct from review_day::text or decision->'executionAuthorized' is distinct from 'false'::jsonb
     or wake is distinct from (case when decision->'task'->>'kind'='wait' then (decision->'task'->>'reviewOn')::date end)
     or wake<=review_day then raise exception 'Invalid review plan'; end if;
  if decision->'task'->>'kind'='closed' then
    update collectant_private.gmail_threads set next_check=null,lease=null where org=workspace and id=key_id;
  end if;
  insert into collectant_private.plans values(workspace,key_id,current_case.plan_version,current_case.head,
    case when op='refresh' then 'timer' else 'event' end,review_day,decision);
  return 'true'::jsonb;
end $$;
revoke all on function public.collectant_review_v1(jsonb) from public,anon,authenticated;
grant execute on function public.collectant_review_v1(jsonb) to service_role;
commit;
