-- Read-only aggregate checks for Collectant M2. Run on an isolated, restored
-- Supabase database as its authorized database administrator (not an anon/API
-- session subject to tenant filtering). No customer IDs or contents returned.
begin transaction isolation level repeatable read read only;
set local statement_timeout = '30s';
set local lock_timeout = '5s';

-- A missing migration-history relation is a blocker, not evidence of success.
select version from supabase_migrations.schema_migrations
where version in ('0117','0118','0119','0120') order by version;

select 'cases' as metric, count(*) as total from public.collection_cases
union all select 'events', count(*) from public.collection_case_events
union all select 'receipts', count(*) from public.collection_review_receipts
union all select 'baselines', count(*) from public.collection_pilot_baselines
union all select 'cohort_total', count(*) from public.collection_pilot_cohort
union all select 'cohort_linked', count(*) from public.collection_pilot_cohort where invoice_id is not null
union all select 'cohort_detached', count(*) from public.collection_pilot_cohort where invoice_id is null;

-- Each of these counts must be zero before identity backfill. Historical
-- review receipts may legitimately have a revision below the current case.
with event_stats as (
  select invoice_id, count(*) as n, min(revision) as first_revision,
         max(revision) as last_revision, count(distinct id) as unique_ids
  from public.collection_case_events group by invoice_id
), checks as (
  select 'case_invoice_missing_or_wrong_org' as check_name, count(*) as violations
  from public.collection_cases c left join public.invoices i on i.id = c.invoice_id
  where i.id is null or i.organization_id is distinct from c.organization_id
  union all
  select 'event_without_case', count(*) from public.collection_case_events e
  left join public.collection_cases c on c.invoice_id = e.invoice_id where c.invoice_id is null
  union all
  select 'event_revision_or_id_mismatch', count(*) from public.collection_cases c
  left join event_stats e on e.invoice_id = c.invoice_id
  where coalesce(e.n,0) <> c.revision or coalesce(e.unique_ids,0) <> c.revision
     or (c.revision > 0 and (e.first_revision <> 1 or e.last_revision <> c.revision))
  union all
  select 'review_case_missing_wrong_org_or_revision', count(*) from public.collection_review_receipts r
  left join public.collection_cases c on c.invoice_id = r.invoice_id
  where c.invoice_id is null or c.organization_id is distinct from r.organization_id or r.case_revision > c.revision
  union all
  select 'baseline_case_missing_or_wrong_org', count(*) from public.collection_pilot_baselines b
  left join public.collection_cases c on c.invoice_id = b.invoice_id
  where c.invoice_id is null or c.organization_id is distinct from b.organization_id
  union all
  select 'baseline_missing_cohort', count(*) from public.collection_pilot_baselines b
  left join public.collection_pilot_cohort h on h.invoice_id = b.invoice_id where h.id is null
  union all
  select 'linked_cohort_baseline_mismatch', count(*) from public.collection_pilot_cohort h
  left join public.collection_pilot_baselines b on b.invoice_id = h.invoice_id
  where h.invoice_id is not null and (b.invoice_id is null or h.organization_id is distinct from b.organization_id
    or h.enrolled_at is distinct from b.enrolled_at or h.currency is distinct from b.currency
    or h.initial_cash is distinct from public.collection_pilot_initial_cash(b))
  union all
  select 'duplicate_case_invoice', count(*) from (select invoice_id from public.collection_cases group by invoice_id having count(*) > 1) d
  union all
  select 'duplicate_linked_cohort', count(*) from (select invoice_id from public.collection_pilot_cohort where invoice_id is not null group by invoice_id having count(*) > 1) d
)
select check_name, violations from checks order by check_name;

-- Separate evidence-quality diagnostic. Missing/changed ledger rows are not
-- grounds to overwrite a frozen baseline or recreate a detached case.
with prior as (
  select b.invoice_id, b.cash_received, b.tds_recorded, b.currency,
         cardinality(b.prior_payment_ids) as expected_count,
         count(p.id) as found_count, count(distinct p.id) as unique_count,
         coalesce(sum(p.amount),0) as cash_total, coalesce(sum(p.tds_amount),0) as tds_total,
         coalesce(bool_or(p.id is not null and p.currency is distinct from b.currency),false) as bad_currency
  from public.collection_pilot_baselines b
  left join lateral unnest(b.prior_payment_ids) as prior_id(id) on true
  left join public.invoice_payments p on p.id = prior_id.id and p.invoice_id = b.invoice_id
  group by b.invoice_id,b.cash_received,b.tds_recorded,b.currency,b.prior_payment_ids
)
select count(*) filter (where found_count <> expected_count or unique_count <> expected_count
  or cash_total is distinct from cash_received or tds_total is distinct from tds_recorded or bad_currency) as baseline_evidence_exceptions
from prior;

-- Compare denominator per currency before and after any later isolated trial.
select currency, count(*) as enrolled, count(*) filter (where invoice_id is null) as detached,
       sum(initial_cash) as frozen_initial_cash
from public.collection_pilot_cohort group by currency order by currency;

rollback;
