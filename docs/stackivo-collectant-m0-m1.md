# Collectant M0–M1 implementation checkpoint

Date: 6 December 2026. Scope: native-only code seam and repository dependency audit. No schema or runtime feature activation.

## M0: dependency inventory

| Dependency | Existing identity | Cutover requirement |
|---|---|---|
| `0117` cases/events, append RPC | Invoice PK/FK, sequential revision, event uniqueness; native ownership and promise cash baseline | Preserve event IDs/revisions, scope by case and source; keep old RPC compatibility until all writers migrated |
| `0118` review receipts, record RPC | Invoice, case revision, item key and org; receipt is review intent only | Preserve original receipt fingerprints and revalidation, never turn receipt into execution permission |
| `0119` baseline, enroll RPC | Native invoice, frozen ledger IDs and financial summary | Preserve prospective baseline exactly; no retrospective baseline fabrication |
| `0120` retained cohort, capture trigger | Baseline invoice FK nullable on deletion; frozen currency and initial cash | Preserve detached rows and cohort denominator; never recreate links from guesses |
| `case-server.ts` | Scoped invoice/history/claim/contact reads; append/record RPCs; queue cursor | Adapter introduced in M1; persistence and public native IDs unchanged |
| `case-replay.ts`, `case-policy.ts`, `review-queue.ts` | Native policy state, exact review hash | Neutral in-memory case ID with native compatibility projection; keep hash and receipt output stable |
| `pilot-server.ts`, `pilot-cohort-server.ts` | Native enrolment, ledger and measurement queries | Keep measurement unchanged at M1; separate external provenance before M5 |
| `pilot-actions.ts`, pilot routes and evidence-preview actions | Native invoice URL, gate, case snapshot and revision | Preserve existing entry points and gating; external routes must resolve their own source |
| `src/lib/supabase/types.ts` | Native row/RPC signatures | Update alongside reviewed migrations, not in advance |
| Invoice reminder cron routes | Independent native reminder engine | No collection writes found in these cron routes; keep existing reminder path running during collection cutover |

Repository inventory covers `src`, `scripts` and migrations through `0120`. This is not a live database inventory. Applied migration versions, actual row counts, integrity checks and production deployment compatibility have not been verified in this step.

### Preflight required before M2

- Select an isolated database with the intended migration history and a recoverable snapshot. Verify migrations 0117–0120 and enumerate case/event/receipt/baseline/cohort counts, including detached cohort rows.
- Verify ownership against invoice/case/baseline rows, exact event revisions, unique native identity, cohort capture parity and financial baseline consistency. Do not repair suspect rows automatically.
- Capture native sample outcomes (by currency), review keys and ledger/baseline references. Verify rollback using the snapshot and compare after migration. No customer data needs to enter a model.
- Before key cutover, enforce a short collection-only write freeze across enrollment, append and receipt writers, including previously deployed callers, except the explicitly authorized migration role. Verify denied collection writes and successful ordinary invoice flows; drain in-flight collection writes and resume only after checks pass. Exact enforcement mechanism is part of M2/M3 review, not implemented here.

## M1: native compatibility slice

- `native-receivable.ts` builds a source-tagged read observation over already-authorized native reads. It identifies its provenance as invoice summary, not independent proof of payment. No fabricated receivable ID, external sources, financial writes or auth decisions.
- `case-policy.ts` introduces case-ID state/observation, while the existing public native methods preserve invoice-shaped output. Replay uses neutral in-memory identity and projects to the original shape. The review hash continues to use the original native ID alias and byte-identical input fields.
- No external adapter, schema migration, new route, onboarding flow, model invocation or autonomous communication. The current case API, permissions, RPC signatures, measurement functions and gates are unchanged.
- `native-receivable.test.ts` freezes an existing review fingerprint and verifies exact observation shape, decision compatibility, stale paid status, partial payment, withholding, credit, contact preferences, claim, currency and identity rejection. Existing replay, policy, outcome and retained-cohort tests remain regression coverage.

## Status and next decision

M0 repository inventory is complete. M1 code-only changes passed TypeScript checking and the collection regression suite (57 tests). The full test suite passed 182 tests. Live M0 preflight remains outstanding; do not run an additive migration until preflight and M2 design have been reviewed. Existing tests demonstrate regression coverage on fixtures, not proof that production rows migrate safely or that payment recovery rates improve.
