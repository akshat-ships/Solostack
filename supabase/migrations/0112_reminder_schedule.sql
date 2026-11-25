-- 0112 — Smarter payment reminders (Track 2.2)
--
--   user_profiles.reminder_offsets   days relative to the due date when the
--       client is reminded: negative = before, 0 = on the day, positive =
--       after. Default keeps today's behaviour (3 and 1 days before; 1, 7 and
--       14 after).
--   clients.reminders_paused / invoices.reminders_paused   stop reminders
--       for one client or one invoice.
--   invoices.reminder_last_offset / _sent_at / _count   which step went out
--       last, so a missed cron run catches up instead of skipping a step,
--       and nothing is sent twice.
--
-- The existing invoice_send_reminders switch (Settings → Invoices) now
-- actually controls client reminders; before this the cron ignored it.
-- Re-runnable.

begin;

alter table public.user_profiles
  add column if not exists reminder_offsets integer[] not null default '{-3,-1,1,7,14}';

alter table public.user_profiles drop constraint if exists user_profiles_reminder_offsets_check;
alter table public.user_profiles add constraint user_profiles_reminder_offsets_check
  check (
    cardinality(reminder_offsets) <= 8
    and -15 <= all (reminder_offsets)
    and 90 >= all (reminder_offsets)
  );

alter table public.clients
  add column if not exists reminders_paused boolean not null default false;

alter table public.invoices
  add column if not exists reminders_paused boolean not null default false,
  add column if not exists reminder_last_offset integer,
  add column if not exists reminder_last_sent_at timestamptz,
  add column if not exists reminder_count integer not null default 0;

-- Open invoices by due date, for the reminder run.
create index if not exists invoices_open_due_idx
  on public.invoices (due_date)
  where status in ('sent', 'viewed', 'overdue', 'partially_paid');

commit;
