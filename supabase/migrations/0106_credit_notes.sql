-- 0106 — GST credit notes (Track 1.4)
--
-- CGST Act s. 34: a credit note reduces the value/tax of an invoice already
-- issued (deficiency, post-sale discount, rate correction, cancellation…).
-- It must reference the original invoice and carry its own serial number
-- (Rule 46/53: ≤ 16 characters, unique per financial year). Issued credit
-- notes are never deleted — they are cancelled.
--
--   credit_notes          org-scoped, RLS like invoices, no delete policy
--   credit_note_counters  per-org, per-FY counter; only the definer RPC writes it
--   next_credit_note_number(fy)  → 'CN/2026-27/0001'
--   invoices.credited_amount kept equal to the sum of issued credit notes by
--   a trigger, which also refuses to credit more than the invoice total.
--
-- Re-runnable.

begin;

-- 1. credit_notes -----------------------------------------------------------
create table if not exists public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  client_id uuid references public.clients(id) on delete set null,
  credit_note_number text not null,
  financial_year text not null,
  issue_date date not null default current_date,
  reason text not null,
  reason_note text,
  -- false = "financial" credit note: no GST reduction (s. 34 time limit
  -- passed, or the invoice had no GST).
  gst_adjusted boolean not null default true,
  currency text not null default 'INR',
  taxable_amount numeric(14,2) not null default 0,
  cgst_amount numeric(14,2) not null default 0,
  sgst_amount numeric(14,2) not null default 0,
  igst_amount numeric(14,2) not null default 0,
  tax_total numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null,
  status text not null default 'issued',
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint credit_notes_number_check
    check (char_length(credit_note_number) between 1 and 16 and credit_note_number ~ '^[A-Za-z0-9/-]+$'),
  constraint credit_notes_fy_check check (financial_year ~ '^[0-9]{4}-[0-9]{2}$'),
  constraint credit_notes_reason_check
    check (reason in ('deficiency', 'post_sale_discount', 'rate_correction', 'cancellation', 'return', 'other')),
  constraint credit_notes_status_check check (status in ('issued', 'cancelled')),
  constraint credit_notes_amounts_check check (
    taxable_amount >= 0 and cgst_amount >= 0 and sgst_amount >= 0 and igst_amount >= 0
    and tax_total >= 0 and total_amount > 0
    and abs(tax_total - (cgst_amount + sgst_amount + igst_amount)) <= 0.01
    and abs(total_amount - (taxable_amount + tax_total)) <= 0.01
    and (gst_adjusted or tax_total = 0)
  )
);

create unique index if not exists credit_notes_org_number_uidx
  on public.credit_notes (organization_id, credit_note_number);
create index if not exists credit_notes_invoice_idx on public.credit_notes (invoice_id);
create index if not exists credit_notes_org_date_idx on public.credit_notes (organization_id, issue_date);

drop trigger if exists set_org_id_on_insert on public.credit_notes;
create trigger set_org_id_on_insert
  before insert on public.credit_notes
  for each row execute function public.set_organization_id_on_insert();

alter table public.credit_notes enable row level security;

drop policy if exists credit_notes_select_org on public.credit_notes;
create policy credit_notes_select_org on public.credit_notes
  for select to authenticated
  using (public.is_org_member(organization_id, (select auth.uid())));

drop policy if exists credit_notes_insert_org on public.credit_notes;
create policy credit_notes_insert_org on public.credit_notes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[])
  );

drop policy if exists credit_notes_update_org on public.credit_notes;
create policy credit_notes_update_org on public.credit_notes
  for update to authenticated
  using (public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]))
  with check (public.has_org_role(organization_id, (select auth.uid()), array['owner','admin','member']::public.org_role[]));

-- No delete policy: issued tax documents are cancelled, never deleted.

drop policy if exists credit_notes_active_org_scope on public.credit_notes;
create policy credit_notes_active_org_scope on public.credit_notes
  as restrictive for all to authenticated
  using (
    organization_id = (select public.current_org_id())
    or not (organization_id = any (coalesce((select public.my_org_ids()), '{}'::uuid[])))
  )
  with check (
    organization_id = (select public.current_org_id())
    or not (organization_id = any (coalesce((select public.my_org_ids()), '{}'::uuid[])))
  );

-- Only status/cancellation may change after issue.
create or replace function public.credit_notes_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.invoice_id, new.credit_note_number, new.financial_year, new.issue_date,
      new.taxable_amount, new.cgst_amount, new.sgst_amount, new.igst_amount,
      new.tax_total, new.total_amount, new.gst_adjusted, new.organization_id)
     is distinct from
     (old.invoice_id, old.credit_note_number, old.financial_year, old.issue_date,
      old.taxable_amount, old.cgst_amount, old.sgst_amount, old.igst_amount,
      old.tax_total, old.total_amount, old.gst_adjusted, old.organization_id) then
    raise exception 'An issued credit note cannot be edited; cancel it and issue a new one'
      using errcode = '42501';
  end if;
  if old.status = 'cancelled' and new.status <> 'cancelled' then
    raise exception 'A cancelled credit note cannot be reinstated' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists credit_notes_guard_update on public.credit_notes;
create trigger credit_notes_guard_update
  before update on public.credit_notes
  for each row execute function public.credit_notes_guard_update();

-- 2. invoices.credited_amount + sync trigger -----------------------------------
alter table public.invoices
  add column if not exists credited_amount numeric(14,2) not null default 0;

alter table public.invoices drop constraint if exists invoices_credited_amount_check;
alter table public.invoices add constraint invoices_credited_amount_check check (credited_amount >= 0);

create or replace function public.credit_notes_sync_invoice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice uuid := coalesce(new.invoice_id, old.invoice_id);
  v_total numeric;
  v_credited numeric;
begin
  -- Lock the invoice so two concurrent credit notes can't both pass the cap.
  select i.total_amount into v_total from public.invoices i where i.id = v_invoice for update;

  select coalesce(sum(c.total_amount), 0) into v_credited
    from public.credit_notes c
   where c.invoice_id = v_invoice and c.status = 'issued';

  if v_credited > coalesce(v_total, 0) + 0.01 then
    raise exception 'Credit notes would exceed the invoice total' using errcode = '23514';
  end if;

  update public.invoices set credited_amount = v_credited where id = v_invoice;
  return null;
end $$;

drop trigger if exists credit_notes_sync_invoice on public.credit_notes;
create trigger credit_notes_sync_invoice
  after insert or update on public.credit_notes
  for each row execute function public.credit_notes_sync_invoice();

-- 3. Numbering -----------------------------------------------------------------
create table if not exists public.credit_note_counters (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  financial_year text not null,
  next_number integer not null default 1,
  primary key (organization_id, financial_year)
);
alter table public.credit_note_counters enable row level security;
-- No policies: only next_credit_note_number() touches it.

create or replace function public.next_credit_note_number(p_fy text, p_org uuid default null)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org uuid := coalesce(p_org, public.current_org_id());
  v_n integer;
begin
  if p_fy !~ '^[0-9]{4}-[0-9]{2}$' then
    raise exception 'invalid financial year' using errcode = '22023';
  end if;
  if v_org is null or not public.can_number_invoices(v_org) then
    raise exception 'not allowed to number credit notes for this organization' using errcode = '42501';
  end if;

  insert into public.credit_note_counters as c (organization_id, financial_year, next_number)
  values (v_org, p_fy, 2)
  on conflict (organization_id, financial_year)
  do update set next_number = c.next_number + 1
  returning c.next_number - 1 into v_n;

  -- 'CN/2026-27/0001' = 15 chars; up to 99,999 stays within 16.
  return 'CN/' || p_fy || '/' || lpad(v_n::text, 4, '0');
end $$;

revoke all on function public.next_credit_note_number(text, uuid) from public, anon;
grant execute on function public.next_credit_note_number(text, uuid) to authenticated, service_role;

commit;
