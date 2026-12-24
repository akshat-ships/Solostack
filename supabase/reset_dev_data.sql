-- Empties Stackivo so it can be tried from a brand-new sign-up.
-- THIS CANNOT BE UNDONE. Only run it while there are no real customers.
--
-- Deletes: every account (including yours), and every workspace, client, invoice,
--   agreement, project, case, message, log and recurring invoice.
-- Keeps:   the table structure and security rules, platform settings, support canned
--   replies, billing coupons, built-in welcome templates, and the list of email
--   addresses that bounced or asked for no more email.
-- Uploaded files stay in Storage. Empty those buckets in the Supabase dashboard.
--
-- How to run: Supabase dashboard, SQL Editor, paste all of this, Run.
-- It either finishes completely or changes nothing. The table it shows at the end
-- should say 0 for everything under "emptied".

begin;

do $$
declare
  kept constant text[] := array[
    'platform_settings', 'support_canned_responses', 'billing_coupons',
    'email_suppressions', 'welcome_document_templates', 'admin_metrics'
  ];
  targets text;
begin
  -- Read the live list of tables, so one added later is never missed.
  select string_agg(format('public.%I', c.relname), ', ')
    into targets
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and not c.relispartition
    and c.relname <> all (kept)
    -- Leave anything that belongs to a Postgres extension alone.
    and not exists (
      select 1 from pg_depend d
      where d.objid = c.oid and d.classid = 'pg_class'::regclass and d.deptype = 'e'
    );

  -- No CASCADE on purpose: if a kept table depended on one of these, this stops
  -- and rolls back instead of quietly emptying the kept table too.
  execute 'truncate table ' || targets || ' restart identity';
end $$;

delete from public.welcome_document_templates where is_system is not true or user_id is not null;

-- Accounts go last. Sign-ins and sessions are removed with them.
delete from auth.users;

commit;

select 'emptied' as part, 'accounts' as item, count(*) as rows_left from auth.users
union all select 'emptied', 'profiles', count(*) from public.user_profiles
union all select 'emptied', 'workspaces', count(*) from public.organizations
union all select 'emptied', 'clients', count(*) from public.clients
union all select 'emptied', 'invoices', count(*) from public.invoices
union all select 'emptied', 'recurring invoices', count(*) from public.recurring_invoices
union all select 'emptied', 'collectant cases', count(*) from public.deal_records
union all select 'emptied', 'product menus', count(*) from public.product_shortcuts
union all select 'kept', 'platform settings', count(*) from public.platform_settings
union all select 'kept', 'built-in templates', count(*) from public.welcome_document_templates
union all select 'kept', 'coupons', count(*) from public.billing_coupons
order by 1, 2;
