-- Immutable manual review attestations. Never an execution authorisation.
begin;

create table if not exists public.collection_review_receipts (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.collection_cases(invoice_id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  case_revision integer not null check (case_revision between 1 and 1000),
  item_key text not null check (item_key ~ '^[0-9a-f]{64}$'),
  review_day date not null check (isfinite(review_day)),
  actor_id uuid references auth.users(id) on delete set null,
  disposition text not null check (disposition in ('accepted_for_manual_review','declined')),
  kind text not null check (kind in ('internal_review','proposed_communication')),
  action text not null,
  recorded_at timestamptz not null default now(),
  unique (invoice_id, item_key),
  check ((kind = 'internal_review' and action in ('review_escalation','review_dispute','verify_claim','verify_contact','review_balance')) or
         (kind = 'proposed_communication' and action in ('request_status','resolve_document','identify_approver','request_payment_plan','clarify_dependency','follow_up_commitment')))
);

create index if not exists collection_review_receipts_org_key_idx on public.collection_review_receipts(organization_id, item_key);
alter table public.collection_review_receipts enable row level security;
drop policy if exists collection_review_receipts_read on public.collection_review_receipts;
create policy collection_review_receipts_read on public.collection_review_receipts for select to authenticated using (
  organization_id = (select public.current_org_id()) and
  public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]) and
  exists (select 1 from public.collection_cases c where c.invoice_id = collection_review_receipts.invoice_id and c.organization_id = collection_review_receipts.organization_id)
);
revoke all on public.collection_review_receipts from public, anon, authenticated;
grant select on public.collection_review_receipts to authenticated;

-- Service-only: a session-scoped server adapter computes the current item key
-- and obtains the actor from auth.getUser(). Re-check org membership and case
-- revision here. This is not a fully atomic invoice-state validation; a changed
-- invoice/claim produces a new fingerprint on read and the old receipt becomes
-- irrelevant. Future send execution must never consume these receipts.
create or replace function public.record_collection_review(
  p_organization_id uuid, p_invoice_id uuid, p_actor_id uuid,
  p_case_revision integer, p_item_key text, p_review_day date,
  p_disposition text, p_kind text, p_action text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_invoice public.invoices%rowtype;
  v_revision integer;
  v_receipt public.collection_review_receipts%rowtype;
begin
  if not coalesce(public.has_org_role(p_organization_id, p_actor_id, array['owner','admin','member']::public.org_role[]), false) then
    raise exception 'Collection review unavailable' using errcode = '42501';
  end if;
  select * into v_invoice from public.invoices i where i.id = p_invoice_id and i.organization_id = p_organization_id for update;
  if not found or v_invoice.status in ('draft','cancelled') then
    raise exception 'Collection review unavailable' using errcode = '42501';
  end if;
  select c.revision into v_revision from public.collection_cases c where c.invoice_id = p_invoice_id and c.organization_id = p_organization_id for update;
  if not found or v_revision is distinct from p_case_revision or p_review_day is distinct from (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Collection recommendation changed' using errcode = '40001';
  end if;
  insert into public.collection_review_receipts(invoice_id, organization_id, case_revision, item_key, review_day, actor_id, disposition, kind, action)
  values (p_invoice_id, p_organization_id, p_case_revision, p_item_key, p_review_day, p_actor_id, p_disposition, p_kind, p_action)
  on conflict (invoice_id, item_key) do nothing;
  select * into v_receipt from public.collection_review_receipts r where r.invoice_id = p_invoice_id and r.item_key = p_item_key and r.organization_id = p_organization_id;
  if not found or v_receipt.disposition is distinct from p_disposition or v_receipt.case_revision is distinct from p_case_revision or v_receipt.kind is distinct from p_kind or v_receipt.action is distinct from p_action or v_receipt.review_day is distinct from p_review_day then
    raise exception 'Collection review already recorded differently' using errcode = '40001';
  end if;
  return v_receipt.id;
end $$;

revoke all on function public.record_collection_review(uuid,uuid,uuid,integer,text,date,text,text,text) from public, anon, authenticated;
grant execute on function public.record_collection_review(uuid,uuid,uuid,integer,text,date,text,text,text) to service_role;

commit;
