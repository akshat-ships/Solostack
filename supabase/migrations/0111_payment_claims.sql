-- 0111 — Client "I've paid" claims (Track 2.1)
--
-- For direct UPI / bank transfers Stackivo can't see the money, so the client
-- reports it on the invoice page (amount, date, UTR/reference). The freelancer
-- confirms in one tap — which records the payment through the normal ledger
-- path — or rejects it. Claims are created server-side only (service role,
-- after validating the invoice's share token); org members read and decide.
-- Re-runnable.

begin;

create table if not exists public.payment_claims (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  -- Invoice owner (for the org trigger's personal-org fallback).
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(14,2) not null,
  currency text not null default 'INR',
  paid_on date not null,
  method text not null default 'upi',
  reference text,
  payer_name text,
  note text,
  status text not null default 'pending',
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  reject_reason text,
  ledger_id uuid references public.invoice_payments(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint payment_claims_amount_check check (amount > 0),
  constraint payment_claims_method_check check (method in ('upi', 'bank_transfer', 'cheque', 'cash', 'card', 'other')),
  constraint payment_claims_status_check check (status in ('pending', 'confirmed', 'rejected')),
  constraint payment_claims_text_check check (
    (reference is null or char_length(reference) <= 60)
    and (payer_name is null or char_length(payer_name) <= 120)
    and (note is null or char_length(note) <= 500)
    and (reject_reason is null or char_length(reject_reason) <= 300)
  ),
  constraint payment_claims_decision_check check (
    (status = 'pending' and decided_at is null) or (status <> 'pending' and decided_at is not null)
  )
);

create index if not exists payment_claims_invoice_idx on public.payment_claims (invoice_id, status);
create index if not exists payment_claims_org_pending_idx on public.payment_claims (organization_id) where status = 'pending';
-- The same UTR can't be reported twice for one invoice (double submit).
create unique index if not exists payment_claims_invoice_reference_uidx
  on public.payment_claims (invoice_id, lower(reference))
  where reference is not null and status <> 'rejected';

-- organization_id follows the invoice (claims are inserted by the service role,
-- which has no org context).
create or replace function public.payment_claims_set_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select i.organization_id into new.organization_id from public.invoices i where i.id = new.invoice_id;
  return new;
end $$;

drop trigger if exists payment_claims_set_org on public.payment_claims;
create trigger payment_claims_set_org
  before insert on public.payment_claims
  for each row execute function public.payment_claims_set_org();

alter table public.payment_claims enable row level security;

drop policy if exists payment_claims_select_org on public.payment_claims;
create policy payment_claims_select_org on public.payment_claims
  for select to authenticated
  using (public.is_org_member(organization_id, (select auth.uid())));

drop policy if exists payment_claims_update_org on public.payment_claims;
create policy payment_claims_update_org on public.payment_claims
  for update to authenticated
  using (public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]))
  with check (public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]));

-- No insert policy (service role only) and no delete policy (kept as a record).

drop policy if exists payment_claims_active_org_scope on public.payment_claims;
create policy payment_claims_active_org_scope on public.payment_claims
  as restrictive for all to authenticated
  using (
    organization_id = (select public.current_org_id())
    or not (organization_id = any (coalesce((select public.my_org_ids()), '{}'::uuid[])))
  )
  with check (
    organization_id = (select public.current_org_id())
    or not (organization_id = any (coalesce((select public.my_org_ids()), '{}'::uuid[])))
  );

-- Delivery kinds for the freelancer alert and the client's "not found" email.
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
    'payment_claim','payment_claim_rejected',
    'custom'
  ));

commit;
