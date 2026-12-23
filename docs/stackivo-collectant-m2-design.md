# Collectant M2 — additive identity expansion design

Date: 6 December 2026. Status: design and read-only preflight prepared; not an applied migration. Depends on [M0–M1](stackivo-collectant-m0-m1.md) and [technical architecture](stackivo-collectant-technical-architecture.md).

## 1. Objective and scope

Introduce a persistent collection source identity and a separate case identity while existing native invoice URLs, RPCs, ledger operations, review keys, RLS and measurements continue to work. No external intake, new product grants, model calls or communication execution in M2.

Recommendation: provision only the native subtype in M2, with the external-reference/observation subtype specified here but deferred until the case-key transition is proven. That avoids shipping unused financial-evidence storage before its access and retention policies can be tested. This is a narrow sequencing refinement to the architecture, not a change to the planned product.

## 2. Proposed database objects

These are proposed constraints for the next migration, not SQL to run on production. Use the next available migration version after confirming the target history.

| Object | Additive fields and constraints | M2 compatibility |
|---|---|---|
| `collection_receivables` | UUID `id` PK; `organization_id` FK; `source_kind` initially constrained to `native_invoice`; `native_invoice_id` non-null unique FK to `invoices(id)` with cascade; `created_at`; unique `(id, organization_id, native_invoice_id)` | No amounts, parties, tax or ledger copies; source ID independent of case and invoice ID |
| `collection_cases` | `case_id` UUID, `receivable_id` UUID; unique `case_id`, `receivable_id`; composite FK `(receivable_id, organization_id, invoice_id)` to source tuple; check `case_id = invoice_id` | Existing invoice PK and FK remain; native alias continues through M2 |
| `collection_case_events` | `case_id` UUID; candidate unique `(case_id, revision)` and `(case_id, id)` | Preserve old PK, event payload, date, actor, IDs and order |
| `collection_review_receipts` | `case_id` UUID; candidate unique `(case_id, item_key)` | Preserve historical hashes and existing unique key |
| `collection_pilot_baselines` | `case_id` UUID unique | Preserve every frozen ledger ID and financial field |
| `collection_pilot_cohort` | nullable `case_id` UUID unique | Existing invoice FK remains authority for linked/detached state; synchronize its nulling before adding new case FK in M3 |

For the three linked child tables add a composite `(case_id, invoice_id)` FK to a unique case tuple, and a native-alias check. Their original FKs retain cascade semantics; the new FKs must not independently cascade or block the original deletion. Use deferrable, initially deferred no-action FKs for redundant M2 links and test original deletion transaction end to end. Receipts and baselines also require same organization (use `(case_id, invoice_id, organization_id)` composite FK backed by a unique case tuple). Once all native links have been backfilled and verified, make new case and child links non-null in M2 after bridge writers are installed; cohort stays nullable. Do not change any legacy primary key yet.

Native invoice ownership must be checked against the authoritative invoice on every source insertion and case write. A composite parent FK `(native_invoice_id, organization_id)` to invoices would require a new unique parent index and changes to deletion/ownership semantics. Before introducing it, verify current invoice workspace reassignment behavior and the cost of the parent index. M2 must not make ordinary invoice operations depend on untested new ownership constraints. If that integrity cannot be proven with native ownership checks and a scoped parent FK, stop and review the design; do not silently accept a cross-workspace link. New source relation initially has RLS on and no API-role privileges or policies; native reads stay on legacy paths. All source creation remains server/database-owned, with invariants enforced in the database.

## 3. Preserve legacy writers transactionally

Existing deployed writers (`append_collection_case_event`, `record_collection_review`, `enroll_collection_pilot`, cohort capture trigger) omit new fields. We cannot rely on backfill alone or application dual-writes. Proposed database bridge:

1. Native case `BEFORE INSERT`: verify invoice ownership; resolve/create exactly one native source under the invoice's unique source reference, set `case_id = invoice_id` and `receivable_id` from the authoritative source. On concurrent creation resolve the existing source after conflict, with exact org check. Reject caller-provided mismatched IDs. Source insertion and case write are in the same transaction. Existing RPCs lock the invoice before operating on a case.
2. Native case identity cannot be changed by ordinary update; routine revision increments continue unchanged. Check ownership and source tuple on update without acquiring locks in an order conflicting with existing invoice-first RPCs.
3. Event, receipt and baseline `BEFORE INSERT`: obtain the native case alias, validate any supplied case ID and populate it, maintaining original authorization and uniqueness. For baseline/receipt also enforce org agreement. No trigger trusts a client-provided source, actor or org as authority.
4. Cohort capture stays unchanged; its new `BEFORE INSERT` bridge resolves the linked baseline. On `UPDATE OF invoice_id` caused by legacy `ON DELETE SET NULL`, clear `case_id` in that same row update. Never populate a detached row from historical amounts or an ID guess. Do not install a second independent `ON DELETE SET NULL` FK in M2, which could temporarily violate alias equality.
5. Restrict bridge routines to the required internal invocation paths, schema-qualify every object and fix search paths. Do not broaden table/RPC grants; review SECURITY DEFINER ownership explicitly. No public source-write function. Blocks of legacy writes after install should be tested from both authenticated and service-role sessions.

Avoid a period where new native cases can exist without source/child links. Bridge installation, backfill and constraints must either commit together or be protected by an explicitly reviewed collection-only write freeze until complete. Do not use an eventual batch dual-write.

## 4. Backfill and validation sequence

| Step | Operation | Required result |
|---|---|---|
| A | Preflight on restored target snapshot | Migration history includes 0117–0120; all structural checks zero; evidence-quality exceptions reviewed separately |
| B | Capture pre-change state and verify restore | Original case/event/receipt/baseline/cohort rows plus source invoice/ledger references independently reconciled; no sensitive payload exported beyond authorised test environment |
| C | DDL and bridge installation under controlled collection-only maintenance | Legacy readers/writers see only complete old or complete new state; avoid indefinite blocking of live invoice operations |
| D | Insert missing native source for each existing case; set case alias and source link | Exactly one source per case at backfill; no source for a merely overdue unenrolled invoice |
| E | Populate event/receipt/baseline links using existing invoice FK; populate cohort links only for non-null invoice FK | Row counts and all original fields identical; detached rows remain detached |
| F | Validate constraints, uniqueness, scoped ownership and replay | No unmatched link, no duplicate case or source, native exact fingerprint and outcomes unchanged |
| G | Exercise old RPCs after the bridge, including failed/stale/duplicate requests | New native enrollment produces exactly one source/case/event/baseline/cohort; subsequent updates and receipts preserve identity; rejected requests do not persist extra rows |
| H | Exercise deletion and workspace boundary scenarios | Old invoice/case deletion behavior and cohort detachment preserved; no cross-org links; native payment paths remain operational |

For backfill rerun within a disposable trial, resolve sources by unique native invoice reference rather than choosing a fresh ID every time; only update new null fields and reject mismatched preexisting values. Preserve all original timestamps. Never rebuild a baseline, recompute a stored cohort amount, add a payment or touch an accounting document. Do not use `ON CONFLICT DO UPDATE` to overwrite authoritative historical rows.

## 5. Maintenance, rollback and release gates

- Before any shared deployment, determine actual lock duration and size from the restored test data. DDL locks on collection tables can indirectly block invoice operations that use the collection RPCs. Bound `lock_timeout` and `statement_timeout`; don't wait indefinitely or retry automatically. Use a short announced collection-specific maintenance window if required.
- A feature flag is not enough to freeze old server versions. If a freeze is needed, inventory every executable RPC and privileged writer, revoke/deny the collection-only write entry points and drain active requests before DDL. Restore exactly the original grants only after verification. Never revoke invoice payments, core reminders or ordinary ledger paths. No permanent freeze or production change requested in this design step.
- Within the migration transaction, failure rolls back the complete expansion. After commit, preferred rollback is disable further release changes and keep compatible new links; old apps continue to write through bridge triggers. A destructive down migration is not the default. If an isolated rollback rehearsal drops bridge objects and new columns, first confirm no external data or newer consumers exist and ensure original row snapshots and grants are preserved. Do not run this against production by default.
- Before M3, require complete native alias links, no unexpected identity changes, successful mixed-version native writers, replay/review hash parity and outcomes/cohort reports by currency. Do not enable external intake until M3/M4 and an allowlisted M5 gate pass.

## 6. External source design (later gated implementation)

The source-kind contract will eventually support `external_manual`. Expand the source table to exactly one native or external reference, with scoped payer/reference namespace and unique external reference, and make the native FK nullable. Store external source metadata and authorized append-only observations separately. Unknown balance, currency, due date and verification status must remain explicit; no fake invoice rows, no guessed tax or native ledger links. For external receivables, case ID is generated independently of external reference. Add observation revision, as-of date, independently supported versus attested evidence, actor and source-scoped evidence links; preserve observation history. Exact schema, retention and RLS require a distinct M4 review. External sources do not participate in native accounting or existing reminder RPCs.

## 7. Read-only preflight and next action

Run [`supabase/collection_m2_preflight.sql`](../supabase/collection_m2_preflight.sql) against an isolated restored Supabase instance using an authorised database administrator session. It opens a read-only repeatable-read transaction and returns migration versions, aggregate counts, cross-source/tenant and history integrity checks, evidence-quality exception count, and frozen denominators by currency. It does not return customer identifying details or modify records. All structural violations must be zero and all four migration versions must be present. Evidence-quality exceptions require investigation, not a historical data rewrite.

No local PostgreSQL client, Supabase CLI or Docker runtime was found during this step. The SQL has been reviewed against repository migration definitions but has not been executed on PostgreSQL. Do not assume syntax, database consistency or live migration compatibility has been proven. A draft is now available at [`supabase/collection_m2_candidate.sql`](../supabase/collection_m2_candidate.sql), deliberately outside `supabase/migrations/`. It takes an invoice-table lock, so it is for isolated rehearsal only and ends with `ROLLBACK`. It implements the native-only source table, composite invoice ownership FK, bridge triggers, exact pre-existing-row parity and new link checks. The composite invoice FK prevents reassignment of collected invoices across organizations; inspect legitimate reassignment and parent-index cost before promotion. A receivable survives direct case deletion until its native invoice or organization is removed; that supports stable native source identity if a case is re-enrolled, while the old cohort remains detached. Review this behavior before promotion.

Next: obtain a safely restored test instance, execute preflight, review results, run the rollback-only candidate, then run the full [M2 rehearsal checklist](stackivo-collectant-m2-rehearsal.md). Only after these checks pass may a reviewed versioned migration be created. Do not place an untested draft in the active migration folder where an ordinary `db push` would deploy it.
