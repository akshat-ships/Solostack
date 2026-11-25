-- 0108 — 'accountant' organisation role (Track 1.8, part 1 of 2)
--
-- A new enum value can't be used in the same transaction that adds it, so the
-- value lives in its own migration and 0109 adds the policies that use it.
-- Re-runnable: ADD VALUE IF NOT EXISTS.

alter type public.org_role add value if not exists 'accountant';
