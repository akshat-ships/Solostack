# Collectant evidence review lifecycle

Date: 6 December 2026. Application-only reference implementation for a future durable scoped evidence repository. No SQL migration, model call, production write, financial mutation or communication. Existing version-1 case journal and fictional specialist lab remain unchanged.

## Model and transitions

Evidence is an independent append-only journal with a monotonic evidence head, case revision at each event, actor, workspace, case, request ID, review day and typed command. All original registration payloads remain in history. Current evidence is a deterministic projection, not a mutable source-of-truth row.

| Operation | Required conditions | Result |
|---|---|---|
| Register | Current case revision, scoped source, unique evidence ID and exact source/fact identity | Active candidate or explicitly reviewed reference (server adapter must verify source and authority) |
| Confirm | Active candidate, separate operator review reference | Active reviewed reference, original candidate and reviewer history retained |
| Reject | Active ordinary candidate, explicit review reference | Rejected historical record, no deletion or re-registration of identical source/fact |
| Supersede | Active ordinary evidence, independently reviewed active same-fact replacement recorded at a strictly newer case revision | Old evidence remains historical, replacement link recorded; only active evidence passed to Reviewer |

Reported AI blocker/promise/payment facts cannot be promoted by simply toggling status. A separate reviewed fact or domain command is required. Payment reports, disputes, contested delivery and contact objections cannot be rejected or superseded through the generic evidence journal. They continue to hold relevant proposals. Payment allocation and dispute resolution need separate authoritative evidence and scoped workflows; a contact objection cannot be circumvented. Closing a case or correcting a balance does not retrospectively erase evidence or change historical approvals.

Document supersession requires the same document reference and status; an acknowledgment is a distinct fact. Do not clear a new request with an old acknowledgment. Supersession only changes the active evidence view, never rewrites the case's payer, due date, balance or contact authority. No automatic evidence deletion or contradiction inference.

## Code interfaces

- `collectant-evidence-journal.ts`: strict schemas, contiguous replay, active/historical projection, protected holds, idempotent exact retries and dual case/evidence revision checks.
- `collectant-evidence-service.ts`: server-only internal factory. A future repository must derive scope from the authenticated context, recheck membership and authorize source/review references from the actual scoped records within the transaction; atomically compare both authoritative heads and append only after successful validation. The generic command payload is internal, not a public write API.
- `planCollectantResolutionFromJournal` in `collectant-resolution.ts`: replays active evidence and returns combined read-only next task with both case and evidence revisions. A changed head invalidates the assessment; it never authorizes execution. Existing base workflow version-1 behavior is not reinterpreted.

The repository must read a consistent case/evidence snapshot, enforce event and request uniqueness, preserve original source versions and evidence hash/reference integrity, and enforce source and review-role authorization for every new command. Exact retries do not append; changed payload or actor fails. Source identity in this application reference uses exact scoped source-kind/reference/fact key; a durable source catalog must resolve canonical immutable evidence versions and duplicates. No truncated tail accepted. Bound history and active evidence counts; archive only through a reviewed future policy. Actual PostgreSQL concurrency, RLS, source storage, access/retention and rollback remain untested.

## Validation and next gate

Unit tests cover candidate confirmation/rejection, exact retry, duplicate source/fact, conflicting payer supersession, protected payment/dispute/objection holds, mixed scope and stale/truncated case/evidence heads, explicit source authorization and membership, and advisory projection. The repository tests use an in-memory transactional contract fixture, not a deployed database. No production UI changes in this increment.

The [scoped receipt allocation transaction plan](stackivo-collectant-payment-allocation.md) now covers credit identity, existing allocation uniqueness, independent source review authority, case/evidence head freshness, explicit operator confirmation and partial/full balance outcome. Next complete supervised intervention receipt contracts and implement actual persisted evidence/review and payment allocation adapters on the validated schema rather than continuing to add unrelated prototypes. The database rehearsal is still outstanding.
