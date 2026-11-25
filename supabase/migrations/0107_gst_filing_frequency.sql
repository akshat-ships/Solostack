-- 0107 — GST return filing frequency (Track 1.6)
--
-- Monthly filers: GSTR-1 by the 11th, GSTR-3B by the 20th.
-- QRMP (quarterly) filers: GSTR-1 by the 13th, GSTR-3B by the 22nd/24th
-- after the quarter. The compliance page shows the right dates once set.
-- Re-runnable.

begin;

alter table public.user_profiles
  add column if not exists gst_filing_frequency text;

alter table public.user_profiles drop constraint if exists user_profiles_gst_filing_frequency_check;
alter table public.user_profiles add constraint user_profiles_gst_filing_frequency_check
  check (gst_filing_frequency is null or gst_filing_frequency in ('monthly', 'quarterly'));

commit;
