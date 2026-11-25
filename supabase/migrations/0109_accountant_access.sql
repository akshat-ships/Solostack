-- 0109 — CA / accountant access (Track 1.8, part 2 of 2)
--
-- An accountant is an organisation member who can READ the money side —
-- clients, invoices and their items, recurring invoices, credit notes and
-- payment records — and nothing else. They can't write anything: every write
-- policy already requires owner/admin/member, and 'accountant' isn't in those
-- lists. On top of that, a restrictive policy hides the rest of the workspace
-- (projects, contracts, files, portals, proposals, meetings, time, activity…)
-- from them.
--
-- Accountants don't take a paid seat (enforced in the app).
--
-- Also: team members could not see an invoice's payment history, because
-- invoice_payments only had owner (user_id) policies. Org members — including
-- accountants — can now read payments of invoices they can see.
--
-- Re-runnable.

begin;

-- 1. Helper -------------------------------------------------------------------
create or replace function public.is_org_accountant(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members om
    where om.organization_id = p_org
      and om.user_id = (select auth.uid())
      and om.role = 'accountant'
      and om.joined_at is not null
      and om.revoked_at is null
  );
$$;

revoke all on function public.is_org_accountant(uuid) from public, anon;
grant execute on function public.is_org_accountant(uuid) to authenticated;

-- 2. Hide non-financial tables from accountants ---------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'projects','contracts','files','portals','time_entries','proposals',
    'document_templates','welcome_documents','lead_forms','meetings',
    'questionnaires','project_costs','project_members','api_keys','webhooks',
    'activity_events','notifications'
  ]
  loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = t and column_name = 'organization_id'
    ) then
      execute format('drop policy if exists %I on public.%I', t || '_not_for_accountants', t);
      execute format(
        'create policy %I on public.%I as restrictive for all to authenticated
           using (organization_id is null or not public.is_org_accountant(organization_id))
           with check (organization_id is null or not public.is_org_accountant(organization_id))',
        t || '_not_for_accountants', t
      );
    end if;
  end loop;
end $$;

-- 3. Payment history readable by the invoice's org ------------------------------
-- Visibility follows the invoice: if RLS lets you see the invoice, you can see
-- its payments. Writes stay owner-only (payments are recorded server-side).
drop policy if exists invoice_payments_org_select on public.invoice_payments;
create policy invoice_payments_org_select on public.invoice_payments
  for select to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_payments.invoice_id));

commit;
