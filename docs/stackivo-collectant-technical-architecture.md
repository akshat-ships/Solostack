# Stackivo 2.0 — Collectant technical architecture and migration proposal

**Architecture review draft · 6 December 2026.** The founder approved continuation from the [standalone product specification](stackivo-collectant-product-spec.md). This document is a proposed architecture, not a database migration or implementation approval. Preserve the existing supervised pilot, native accounting, permission boundaries and current commercial behavior.

## 1. Current dependency audit

| Existing dependency | Source evidence | Required change |
|---|---|---|
| Case identity | `0117_collection_cases.sql`: `collection_cases.invoice_id` is both PK and FK to native invoices | Decouple case identity from source invoice identity |
| Case events | Same migration: PK `(invoice_id, revision)`, event uniqueness `(invoice_id, id)`; append RPC locks native invoice and case | Introduce stable `case_id`, retain event ordering and atomic revision checks |
| Review receipts | `0118_collection_review_receipts.sql`: FK to case via invoice ID, unique invoice/item fingerprint; service-only insert | Generalize to case ID without turning historical review into execution permission |
| Measurement baseline | `0119_collection_pilot_baselines.sql`: native cash/TDS snapshot, prior ledger IDs, atomic enrolment | Preserve native baselines; add a distinct external observation baseline, no fabricated ledger |
| Cohort | `0120_collection_pilot_cohort.sql`: nullable baseline link via invoice ID, row retained on deletion; trigger/backfill | Generalize nullable link, preserve all original IDs, dates, amounts and detached cases |
| Runtime | `case-policy.ts`, `case-replay.ts`, `review-queue.ts`, `case-server.ts`, pilot/outcome/cohort servers and pages | Introduce source-neutral inputs and data adapters; keep native policy and numeric results in parity |
| Auth and activation | `onboarding/server.ts` forces full onboarding for dashboard; `saveQuickSetup` redirects to dashboard; auth has safe local-return logic | Product-specific entry/guard and intent persistence without falsely marking full business setup complete |
| Commercial grants | `subscription/plans.ts` fixed tiers; `features.ts` and `paywalls.ts` legacy checks; `EARLY_ACCESS_MODE=true` | Add product capability catalogue in shadow mode later; do not change existing pricing/gates now |
| Specialist actions | Ivo tool registry, domain operations, automation executor and prepared actions | Reuse authorised services and audit conventions but expose a narrow specialist tool contract; no blanket tool delegation |

This is the key architectural constraint: Collections is currently a native-invoice subdomain, while Collectant needs to become a source-neutral product. A second invoice system or second accounting ledger would create the wrong kind of independence.

## 2. Architectural decision: extend the modular monolith

Keep Next.js, Supabase, existing tenant/role resolution and existing domain services. No repository split, microservice, independent authentication, replacement billing system, or new AI platform. Product independence means separately useful workflow surfaces and capability access, not duplicated infrastructure.

```mermaid
flowchart TD
  C[Collectant UI] --> A[Collection application service]
  R[Reviewer capability] --> A
  V[Verifier capability] --> A
  A --> P[Deterministic case policy]
  A --> S[Receivable source adapter]
  S --> N[Native invoice and ledger]
  S --> E[External reference and observations]
  A --> T[Scoped evidence and review history]
  A --> O[Outcome measurement]
```

Use explicit application service boundaries under the current domain folders, not an open-ended agent-to-agent RPC network. The pure collection decision kernel reasons over a validated observation. The application layer owns source adapters, evidence, permissions and persistence. UI routes and Ivo are callers, not privilege boundaries. A future specialist may ask for an evidence assessment or a proposed reconciliation through a narrow typed interface, not arbitrary tools or database access.

## 3. Proposed identity and source model

Names and field lists below are illustrative specification, not executable SQL. Review exact types, keys, nullability, RLS and data migration against the live schema in a disposable environment before writing DDL.

| Record | Core fields / constraints | Ownership and meaning |
|---|---|---|
| `collection_receivables` | `id` UUID, `organization_id`, `source_kind` (`native_invoice` or `external_manual`), native invoice reference **or** external reference, created metadata, unique active source identity | One collection-facing source identity, no duplicate native balances or tax invoice creation |
| External reference (separate source-specific record) | creditor workspace, confirmed payer reference, external system/account label (manual for MVP), source reference, document/evidence reference, currency, initial attested amount/date | External intake only; not a Stackivo invoice or accounting document. Payer can use a lightweight workspace-scoped client record, not full CRM onboarding |
| External observation history | source ID, monotonically increasing revision, observed date, reported current cash collectible, prior cash/credits/withholding breakdown when known, provenance, actor, verification/missing-data status | Append reviewed observations, not overwriting financial history or inventing unknown tax values. Separate claimed vs independently supported cash |
| `collection_cases` evolved | stable `case_id` UUID PK, scoped `receivable_id`, org, current event revision, legacy nullable `invoice_id` alias for native source | At most one active case per receivable; for this MVP one case history per source. Recovery paths are views over one case |
| `collection_case_events` evolved | `case_id`, org derived/validated, revision, id, actor, actual event time, evidence ref, typed event payload | Unique `(case_id, revision)` and `(case_id, id)`. Existing immutable events preserved. No AI authorizes events |
| `collection_review_receipts` evolved | case ID/revision, snapshot fingerprint/version, action label, manual disposition, actor/time | Existing history preserved; review intent only, not execution authority |
| Evidence and actual intervention receipt (later slice) | Scoped source reference, provenance, reviewed fact/claim distinction, performed action, actor, authority/snapshot, status, timestamps, idempotency key | Separate a predicted task, human review, and actual completed action. Sensitive content retention scoped to case and user authorization |

### Identity and invariants

- Native receivable links to the existing invoice ID and workspace; preserve one canonical invoice/ledger. Use unique native source reference and explicit same-workspace integrity, via composite FK where existing schema permits or validated server/RPC constraints where not. No source-table financial amount copy for native.
- External reference is unique within a workspace and a defined source namespace/payer identity (normalize reference carefully; don't treat manually invented identifiers as external truth). Warn on plausible duplicate amount/date/payer. Require explicit review for external-to-native matches; no automatic merge. Stable receivable ID is independent of changeable display labels.
- Case ID is independent of source. For pre-existing native cases, set `case_id = invoice_id` to preserve identity and compatibility. New native cases may retain that mapping during transition; external cases generate a case UUID independent of external reference. The legacy invoice alias is null for external records, never populated with a fake invoice ID.
- Prevent duplicate active source/case histories with DB constraints. A source switch is a reviewed reconciliation operation, not implicit reassignment: preserve provenance, prevent double count, freeze/close conflicting case, then explicitly link if approved. Defer automated merging and multi-invoice grouping.
- Never move or infer a record across workspaces. Native invoices deleted by normal authorised workflow follow existing data deletion behavior; detach cohort link and respect user/workspace erasure. External deletion ends action ownership and removes sensitive source/evidence; retained cohort policy subject to consent/retention/erasure.

## 4. Source-neutral read and write contract

Propose an internal discriminated `ReceivableObservation`: `caseId`, `receivableId`, `organizationId`, `sourceKind`, source reference, `payerId`/verified commercial contact status, `currency`, `dueDate` (unknown allowed only during intake), `collectibleCash` (unknown vs zero), `cashReceived` or explicit unknown, `settlementState`, pending payment/dispute flag, contact objection/pause preferences, authoritative source revision/snapshot and provenance. `CaseInput` requires valid identity, known currency/due/balance and an eligible source before policy can propose outreach. Unknown or inconsistent source state yields an internal review. Keep `invoiceId` inside native adapter instead of overloading it for external source IDs.

| Operation | Native adapter | External manual adapter |
|---|---|---|
| Read balance and due state | Canonical native invoice and reconciled ledger; do not use legacy paid flag as cash | Read latest authorised external observation, label provenance and missing fields |
| Record payment claim | Existing pending-claim workflow, normal validation | Store unverified report / evidence; no cash mutation |
| Record actual receipts | Existing `recordInvoicePayment`/bank matching only, with normal authority; no new ledger | Operator explicitly records independently supported external payment observation, label verification basis; never create native payment row |
| Confirm promise | Snapshot current source cash baseline under appropriate case/source revision check | Same with source observation and explicit authority; if cash unknown route to review |
| Create action/review | Re-read source and policy, scoped case revision and receipt | Same; no native invoice actions for external reference |
| Read outcome | Existing ledger-based method, exact currency and baseline | Distinct external evidence measure: ledger-verified vs operator-attested cash reported separately. Unavailable if inconsistent, unknown or insufficient evidence |

No financial operation is a generic model tool. Type proposed internal service operations (e.g. `getCaseObservation`, `enrolReceivable`, `appendEvidence`, `reviewRecommendation`, `recordCompletedIntervention`, `observeSettlement`); all resolve authenticated workspace and membership in server context. Avoid public service-role wrappers accepting arbitrary org/actor IDs. Expected revision and idempotency key must accompany actions that persist; scope source and related records at read and write. Keep credentials and permission grants out of model prompts. Source adapters never send messages.

### Reviewer and Verifier capability contracts

- Reviewer returns typed candidate facts, evidence references, contradictions, missing questions and abstention. No asserted legal conclusion, inferred authority, automatic event writes or blanket file permissions. Human confirmation attaches existing evidence to the case.
- Verifier returns source-scoped matching status (matched, ambiguous, missing, inconsistent) plus observed amount/currency and provenance. Native financial truth remains the ledger; external evidence remains classified by source and verification level. A receipt of a reviewed recommendation cannot settle a payment. Existing bank matching and claims are reused, not copied into an LLM.
- Collectant consumes verified/attested observations and runs case policy deterministically. Initial LLM evidence preview is already gated; model unavailability leaves manual workflow available. No direct agent execution tool access. Future provider-neutral inference is useful only after measured performance; no vendor change required now.

## 5. Expand-and-contract migration plan (small steps)

The following is the proposed sequence. Do not rewrite `0117–0120` or delete existing rows. Use new reviewed migrations, backup/restore verification and isolated database checks; exact SQL implementation comes after approval.

### M0 — inventory and preflight

Confirm applied migration versions in the intended test environment, count native cases, events, receipts, baselines and linked/detached cohort rows, identify orphans/duplicates/inconsistent org assignments and capture representative parity fixtures. Validate existing pilot migration behaviors from the previous plan. Audit every DB/RPC caller and old deployment/cron compatibility. Define a reversible write freeze for collection pilot enrollment, manual evidence and review only during cutover, enforced server/DB-side; existing invoice creation/payment/reminders do not stop. No migration against production from this planning session.

### M1 — adapter and identity seam first (code-only, native behavior unchanged)

Introduce source-neutral types and read-only adapter around current native reads. Use case-native identity alias in policy/replay and review mapping without changing stored records or API behavior. Assert the same case decisions, snapshot hashes, baseline metrics and cohort denominators as before for existing cases. Keep old UI/routes and feature gates. If this cannot be proven, stop before data migration.

### M2 — additive identity/schema expansion

Create source table and external source-specific records, initially disabled. Add nullable `case_id`/`receivable_id` to native case tables and nullable new case links to dependent tables; keep existing `invoice_id` constraints and legacy RPCs compatible in this phase. Backfill native source rows and case identity (`case_id=invoice_id`) idempotently from existing authoritative data. Populate new links for events, reviews, native baselines and linked cohort rows. **Do not reconstruct detached cohort links or legacy baselines**. Preserve original event IDs/revisions, receipt IDs/hashes, baseline values, cohort IDs, membership/amounts and timestamps exactly. Validate one-to-one counts, source ownership and no new accounting rows. A transitional native write path must maintain both links transactionally, or enrolment/evidence/reviews remain frozen until cutover; no eventual dual-write race.

### M3 — switch to source-neutral relationships

Only after M2 reconciliation, use the short collection-specific write freeze and one reviewed migration/cutover to enforce stable case/receivable PK/FKs and move dependent unique keys to case ID. Keep native invoice alias as nullable unique, not the identity. Update old native RPCs to delegate to scoped case-ID services or explicitly retire legacy writers; do not allow mixed deployed writer versions to violate invariants. Existing native URLs resolve through the legacy alias then current case ID; new external URLs use case IDs only. RLS for cases and children checks active org, operator role and source ownership; no external record relies on native invoice RLS joins. Child links cannot point into another workspace. Source-specific actions are validated at the DB/service boundary. Validate no old invoice-ID NOT NULL/PK constraints prevent external rows before enabling external intake.

### M4 — generalize measurement deliberately

Preserve frozen native baseline fields and prior ledger IDs. Evolve the baseline identity to case ID and use a source discriminator: native baseline retains its current required ledger/TDS inputs; external baseline requires a linked frozen external observation and original collectible amount/verification basis, not guessed native tax fields or fake payment IDs. Existing native baseline trigger and cohort backfill are replaced only after verifying denominator parity, duplicate protection and detachment semantics. Cohort gains nullable unique case-baseline link; existing invoice link remains historical compatibility only. On deletion both source links detach appropriately; earlier deleted cases remain unknown. Compare native cohorts before/after migration, and surface separate external evidence-quality groupings. Do not add attested external cash to independently verified native totals without explicitly distinguishing sources. No rate for incomplete mature outcomes; no FX mixing.

### M5 — enable external manual intake for a tiny allowlist

Require explicit consent/permissions and validated migrations/UX; keep native pilot unchanged if flag off. Allow manual external reference and correction/reconciliation, not automatic external ingestion or payout. Use the same case policy, review/reporting and verified/attested outcomes, while preventing native-only tools from operating on external cases. Only after native parity, real case replay and cross-workspace tests pass, enable the new product entry for consenting testers. No outbound automation flag included.

### Rollback and compatibility rules

- Before new external records exist, turn off new path and revert application routing/reads to compatible native adapter; retain additive DB fields. If migration validation fails, abort transaction/restore tested backup under approved process. Do not revert to older writer while new incompatible constraints are active.
- After external enrolment exists, **disable new acquisition/execution**, not delete external cases or roll back schema destructively. Preserve read/export/review of existing external records in compatible fallback. Forward-fix migration and restore safe service before re-enabling. Existing native financial operations remain unaffected. Any irreversible contraction of legacy columns is a later separate gate after all clients/RPCs/retention requirements are satisfied.

## 6. Product entry, activation and shared capability layer

### Product entry

Recommend a dedicated authenticated Collectant route family (provisional `/collectant`) sharing auth/session/workspace resolution and common UI primitives, not the full-dashboard onboarding guard. Add explicit protected-route handling and server guard; reuse `requireOrganization` plus operator role checks. Keep full OS routes protected by existing `requireOnboarded`; **never set `onboarding_completed=true` merely to enter Collectant**. Minimal Collectant setup records workspace/creditor identity and consent only; native invoice issuance still requires existing applicable business/GST profile setup. Scope every case and activation to the actual active workspace, not the originally requested cookie.

Product intent is a typed allowlisted product ID (`collectant`) + safe destination enum/opaque local return context, not arbitrary redirect URL, sensitive invoice payload or authorization grant. Preserve through signup/OAuth/onboarding with server-side validation and expiry; after auth revalidate user membership, current workspace and allowed product. Existing users and client portal return flows retain current behavior; an invalid/stale intent falls back safely. Separate public acquisition analytics from private case details (no sensitive attributes in analytics). Activation is an optional per-workspace product state; a user's presentation preference can remember last active product, but cannot create a grant or override another member's role.

### Shared capability catalogue (later modularity gate)

| Layer | Proposed authority | Notes |
|---|---|---|
| Product listing | Static versioned catalogue of stable IDs and display info | Not permission or billing; products compose capabilities |
| Workspace activation | Explicit enabled/disabled product experience for selected workspace | Presentation only; deactivation does not destroy data |
| Commercial grants | Effective workspace grants resolved from legacy tier/approved future individual/bundle grants, scope/expiry | Shadow compare before replacing current checks; no price or early-access flag change now |
| Data and action permissions | Authenticated active org membership, record ownership, actor role, source-specific allowed operations | Server/RPC and RLS enforced independently of activation/grants |
| Execution safety | Case state, review, valid recipient/channel and consent, fresh financial observation, rate/frequency/dedupe/stop constraints | Never bypassed by paid plan, model or Ivo orchestration |
| Usage | Workspace/operator metering according to eventual capability contract | Cost guard for LLM/partner operations; current limits unchanged until approved |

Provisional capabilities: `receivable.read`, `receivable.external.intake`, `collections.case.manage`, `collections.evidence.review`, `payments.verify`, `agreements.review`, `invoice.issue`, `agreement.create`. Define exact scope and role requirements for each when implementing; these names are not new entitlements today. A bundle is a catalogue composition of product/capability grants, not a second data domain. Existing OS uses the same capabilities via compatible adapters over time. Every API/action checks its actual capability and role; navigation visibility has no security significance.

## 7. Execution boundary for later release (not implementation now)

Keep current manual review receipts distinct from real completed interventions. For future supervised sending establish a separate, explicit action type with canonical case/source/revision, narrow recipient/channel and purpose, reviewed content/approval, permission/consent record, idempotency and audit. Re-check actual source settlement, disputes, claims, pause and contact restrictions at execution time; only approved actions and validated existing transports. Coordinate case ownership with legacy reminders before any send path exists. No automated chase across channels, circumvention of contact objections, or deployment of unreviewed model outputs. Record delivery result and verification, not just intention. Agent has no direct fund-handling capability. Human handoff requires explicit permitted evidence scope and appropriate professional review.

## 8. Verification checklist and next engineering checkpoint

| Test group | Required evidence before broader rollout |
|---|---|
| Native parity | Existing case decision, event/review history, review fingerprint compatibility, baseline/cohort arithmetic unchanged; no duplicate invoice or ledger writes |
| Migration | Re-run idempotent; native case/event/review/baseline/cohort counts align; detached members not linked; atomic rollback; old/new writer compatibility; concurrent enrollment/payment/review |
| External | No fake native invoice; source-key uniqueness, missing/unknown fields held for review, duplicate/conflicting observations and currency isolation, no native-only commands |
| Permissions | Active-org/RLS and role boundary on parent and child records, denied anonymous/readonly/revoked access, direct RPC/route checks, deletion and consent behavior |
| Entry and activation | Login/signup/OAuth return intent, already-onboarded and new users, workspace switch, expired/invalid intent, portal and existing dashboard regression; no implicit entitlement |
| Measurement | Native denominator preserved; external verification basis separate; partial/cancelled/withdrawn/stale/missing evidence handled, no inflated cash or causal claim |
| Model and assisted workflow | Manual fallback; grounded extraction benchmark and consented evaluation; no unsupervised action or unauthorized data access |

**Proposed implementation decision:** approve M0–M1 only as the next bounded engineering slice, starting with source-neutral contract and native parity tests; no migration or product launch until separate review. M2–M5 and product-entry work follow approved design and dependency order. A separate detailed implementation plan should enumerate files, tests, exact migration SQL and rollback instructions for each later slice. Model qualification and pilot recruitment remain parallel validation gates. No pricing or unrelated agent build is authorized.
