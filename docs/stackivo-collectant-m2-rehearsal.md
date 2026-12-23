# Collectant M2 isolated migration rehearsal

**Do not execute against production.** The candidate is a draft that requires a restored or disposable test database. It locks the invoices table while rehearsing DDL; rollback does not make that safe for live traffic. Use a database administrator session within the selected isolated environment. Neither SQL file needs a model API key.

## Sequence

1. Confirm target is isolated, snapshot/restore verified, migration history 0117–0120 applied, and test data includes native cases with/without baselines, review receipts, several event revisions, multiple workspaces, and detached cohort rows. A completely empty database cannot establish representative parity.
2. Run `supabase/collection_m2_preflight.sql`. Verify that all four history versions are present, structural violation counts are zero, and any baseline evidence exceptions are explained. Record aggregate counts and per-currency totals.
3. Run `supabase/collection_m2_candidate.sql` in one session. It creates candidate schema and backfills under locks, compares all original row fields with original snapshots inside its transaction, forces deferred FK checks, reports parity, then rolls back. Confirm successful transaction rollback and no source table/columns remain. Do not promote if any statement fails. If the client shows only the last result, confirm the transaction ran without errors and inspect the database after rollback separately.
4. After rollback-only rehearsal and schema review, make a disposable trial copy of the candidate (not a versioned migration), with its final rollback replaced by a commit **only on the isolated database**. Test the matrix below with synthetic fixtures, using existing native application/RPC paths and real test workspace memberships. Check data after each committed transaction, particularly deferred FKs and cascade behavior. Restore the isolated database when finished.

## Acceptance matrix

| Test | Expected result |
|---|---|
| Native pre-existing case without baseline | Case/source links exist; no fabricated baseline/cohort row |
| Native case with baseline, multiple events and receipts | All legacy fields, timestamps, revisions, review hashes, outcome measures unchanged |
| Native enrollment using pre-M2 code | One source, one case, revision 1, one baseline and one linked cohort; old RPC output unchanged |
| Retry enrollment and stale/duplicate event | Original RPC error semantics; no duplicate source, event, case or baseline; no extra rows from failed transactions |
| Subsequent append and review via old RPCs | Source and case identities unchanged; new child link set; review key and old receipt behavior unchanged |
| Two concurrent native writers | No duplicate sources or histories; rejected stale writer leaves no committed extra rows; record lock behavior |
| Two organizations and normal member/viewer roles | Existing RLS and RPC grants unchanged; no cross-workspace reads, source insertion or mismatched links; new table not exposed to API roles |
| Native accounting and ordinary invoice operations | Ledger, invoice summary, issue/pay/cancel/reminder behavior unchanged. Evaluate parent index cost and any legitimate workspace transfer requirement |
| Delete isolated synthetic invoice with case/baseline | Source and dependent case rows removed by existing/new cascade semantics; retained cohort has both invoice_id and case_id null and original frozen denominator fields |
| Delete isolated synthetic case while invoice remains | Original cascade to children preserved; cohort detaches; native source stays linked to invoice for stable identity; verify intentional re-enrollment behavior |
| Org deletion and actor deletion | Existing data erasure and actor nulling semantics preserved; no extra orphan source rows |
| Stale review fingerprints, multi-currency cohort | Existing review/measurement tests pass; compare before/after totals independently of new IDs |
| Rollback compatibility | On rollback-only trial no new schema remains; on committed isolated trial old application still works; restore snapshot then rerun preflight and compare counts |

## Release status

- Repository design and candidate: prepared.
- PostgreSQL syntax and execution: not verified (no local PostgreSQL/Supabase/Docker runtime found).
- Restored data, lock timing, grants, concurrent writers, deletion, application parity: not verified against an isolated database.
- Production migration: not created or applied.

Promote only after recorded results and explicit review of the scoped invoice FK, parent index, trigger owner/grants and deployment maintenance plan. No external source table or outbound collection behavior is enabled by this candidate.
