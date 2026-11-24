-- =============================================================================
-- 0104_tds_and_settlement.sql   (Track 1.2 — TDS on invoices)
--
-- 1. Clients: does this client deduct TDS, and at which rate kind.
-- 2. Invoices: a TDS snapshot taken when the invoice is created/edited
--    (section, rate, expected amount), what has actually been deducted, and
--    the TDS certificate status.
-- 3. invoice_payments: each payment records the cash received AND the TDS
--    the client deducted with it. Settled = cash + TDS >= invoice total.
--    Gateway payments get a unique key so the checkout-verify path and the
--    webhook can't record the same payment twice.
--
-- Stackivo never deducts or files TDS — the client does. These columns hold
-- ESTIMATES and what the user records. Re-runnable.
-- =============================================================================

begin;

-- 1. Clients ------------------------------------------------------------------
alter table public.clients
  add column if not exists tds_applicable boolean not null default false,
  add column if not exists tds_kind text not null default 'professional',
  add column if not exists tds_rate_override numeric(5,2);

alter table public.clients drop constraint if exists clients_tds_kind_check;
alter table public.clients add constraint clients_tds_kind_check
  check (tds_kind in ('professional', 'technical'));

alter table public.clients drop constraint if exists clients_tds_rate_override_check;
alter table public.clients add constraint clients_tds_rate_override_check
  check (tds_rate_override is null or (tds_rate_override >= 0 and tds_rate_override <= 100));

-- 2. Invoices -----------------------------------------------------------------
alter table public.invoices
  add column if not exists tds_applicable boolean not null default false,
  add column if not exists tds_kind text,
  add column if not exists tds_rate_pct numeric(5,2),
  add column if not exists tds_section text,
  add column if not exists tds_expected_amount numeric(14,2) not null default 0,
  add column if not exists tds_deducted_amount numeric(14,2) not null default 0,
  add column if not exists tds_certificate_status text not null default 'not_applicable',
  add column if not exists tds_certificate_ref text,
  add column if not exists tds_certificate_received_at timestamptz;

alter table public.invoices drop constraint if exists invoices_tds_kind_check;
alter table public.invoices add constraint invoices_tds_kind_check
  check (tds_kind is null or tds_kind in ('professional', 'technical'));

alter table public.invoices drop constraint if exists invoices_tds_certificate_status_check;
alter table public.invoices add constraint invoices_tds_certificate_status_check
  check (tds_certificate_status in ('not_applicable', 'pending', 'received'));

alter table public.invoices drop constraint if exists invoices_tds_amounts_check;
alter table public.invoices add constraint invoices_tds_amounts_check
  check (tds_expected_amount >= 0 and tds_deducted_amount >= 0);

-- For the TDS ledger (per client, per financial year).
create index if not exists invoices_tds_ledger_idx
  on public.invoices (organization_id, client_id, issue_date)
  where tds_applicable or tds_deducted_amount > 0;

-- 3. invoice_payments ---------------------------------------------------------
alter table public.invoice_payments
  add column if not exists tds_amount numeric(14,2) not null default 0;

alter table public.invoice_payments drop constraint if exists invoice_payments_tds_amount_check;
alter table public.invoice_payments add constraint invoice_payments_tds_amount_check
  check (tds_amount >= 0);

-- A row may now be TDS-only (cash 0), e.g. TDS the client reports deducting
-- after the cash was already recorded. Cash or TDS must be positive.
alter table public.invoice_payments drop constraint if exists invoice_payments_amount_check;
alter table public.invoice_payments drop constraint if exists invoice_payments_received_amount_check;
alter table public.invoice_payments drop constraint if exists invoice_payments_cash_or_tds_check;
alter table public.invoice_payments add constraint invoice_payments_cash_or_tds_check
  check (amount >= 0 and received_amount >= 0 and (amount > 0 or tds_amount > 0));

-- One ledger row per gateway payment id (verify path + webhook race).
create unique index if not exists invoice_payments_gateway_payment_uidx
  on public.invoice_payments (reference)
  where source = 'razorpay' and reference is not null;

-- 4a. Clear bogus payment amounts on unpaid invoices ---------------------------
-- The recurring-invoice cron set payment_amount = total on invoices it created
-- as "sent", so they looked fully paid in Pulse and Ivo skipped reminding them.
-- An unpaid invoice with no ledger rows has received nothing.
update public.invoices i
   set payment_amount = null,
       payment_recorded_at = null
 where i.status in ('draft', 'sent', 'viewed', 'overdue')
   and i.payment_amount is not null
   and not exists (select 1 from public.invoice_payments p where p.invoice_id = i.id);

-- 4. Backfill the ledger --------------------------------------------------------
-- Before 0104 the online paths (checkout verify, webhook, Smart Collect) marked
-- invoices paid without writing a ledger row. Settlement is now computed from
-- the ledger, so give every paid / partially-paid invoice a row covering what
-- its summary says was received. Idempotent: only the gap is inserted, and the
-- backfill marker stops a second run inserting again.
insert into public.invoice_payments
  (invoice_id, user_id, source, method, amount, currency, received_amount,
   received_currency, fx_rate_to_invoice, paid_at, reference, notes, metadata)
select
  i.id,
  i.user_id,
  'import',
  'other',
  round(gap.amount, 2),
  i.currency,
  round(gap.amount, 2),
  i.currency,
  1,
  coalesce(i.paid_at, i.payment_recorded_at, i.updated_at, now()),
  i.payment_reference,
  'Backfilled from the invoice summary (migration 0104).',
  jsonb_build_object('backfill', '0104')
from public.invoices i
cross join lateral (
  select
    (case when i.status = 'paid' then i.total_amount
          else coalesce(i.payment_amount, 0) end)
    - coalesce((select sum(p.amount) from public.invoice_payments p where p.invoice_id = i.id), 0)
    as amount
) gap
where i.status in ('paid', 'partially_paid')
  and gap.amount > 0.009
  and not exists (
    select 1 from public.invoice_payments p
    where p.invoice_id = i.id and p.metadata ->> 'backfill' = '0104'
  );

commit;
