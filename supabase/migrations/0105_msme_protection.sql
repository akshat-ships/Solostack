-- 0105 — MSME payment protection (Track 1.3)
--
-- MSMED Act 2006, ss. 15–16: a buyer must pay a micro or small enterprise
-- (registered on Udyam) within the agreed term, capped at 45 days from
-- acceptance, or within 15 days when no term was agreed. Late payment
-- carries compound interest (monthly rests) at 3× the RBI bank rate.
--
--   user_profiles: Udyam number + category, and whether overdue reminders
--                  should mention the interest (off by default).
--   invoices:      snapshot at save — does the protection apply, which Udyam
--                  number, and the legal due date the interest runs from.
--
-- Re-runnable.

begin;

-- 1. user_profiles ----------------------------------------------------------
alter table public.user_profiles
  add column if not exists udyam_number text,
  add column if not exists udyam_category text,
  add column if not exists msme_interest_in_reminders boolean not null default false;

alter table public.user_profiles drop constraint if exists user_profiles_udyam_number_check;
alter table public.user_profiles add constraint user_profiles_udyam_number_check
  check (udyam_number is null or udyam_number ~ '^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$');

alter table public.user_profiles drop constraint if exists user_profiles_udyam_category_check;
alter table public.user_profiles add constraint user_profiles_udyam_category_check
  check (udyam_category is null or udyam_category in ('micro', 'small', 'medium'));

-- 2. invoices -----------------------------------------------------------------
alter table public.invoices
  add column if not exists msme_applicable boolean not null default false,
  add column if not exists msme_udyam_number text,
  add column if not exists msme_due_date date;

alter table public.invoices drop constraint if exists invoices_msme_snapshot_check;
alter table public.invoices add constraint invoices_msme_snapshot_check
  check (not msme_applicable or (msme_udyam_number is not null and msme_due_date is not null));

-- Overdue MSME invoices, for the interest/claims views.
create index if not exists invoices_msme_due_idx
  on public.invoices (organization_id, msme_due_date)
  where msme_applicable;

commit;
