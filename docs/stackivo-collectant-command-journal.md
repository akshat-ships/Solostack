# Collectant command and event contract (application increment)

Date: 6 December 2026. This is a code-only increment after the interactive preview. The real database repository, authenticated command endpoint and production activation remain intentionally unimplemented.

## What changed

The workflow preview now retains its synthetic history as versioned commands rather than mutating a case snapshot directly. Each render reconstructs the same state from the journal. Separate strict schemas validate intake, requests, commands and stored events. The server-only service factory consumes a repository abstraction, a trusted authenticated scope resolver and a server-owned review clock. The [PostgreSQL rehearsal](stackivo-collectant-server-reviews.md) adds the external-case adapter and a scheduled review endpoint. Browser examples remain separate.

| Module | Responsibility |
|---|---|
| `collectant-command-schema.ts` | Strict versioned input/event schemas: allowed commands, integer minor cash, calendar dates, allowed currency, bounded text/history |
| `collectant-journal.ts` | Enrollment, contiguous replay, command decision, case-scoped idempotency and normalized source identity |
| `collectant-service.ts` | Internal server-only service contract, current-scope checks, authoritative head parity and transaction plan |
| `collectant-preview.tsx` | Synthetic journals only; uses the same schema/replay/decision rules without touching the server service |
| `collectant-workflow.ts` | Existing deterministic resolution and transition rules; financial evidence remains operator-attested |

## Command semantics

- Request: `{kind, caseId, requestId, intake}` for enrollment or `{kind, caseId, requestId, command}` for updates. The command includes `expectedRevision` and a reference to the reviewed evidence. Unknown fields and commands are rejected, including caller-supplied actor, scope, server date, cash observation, arbitrary approval action, verification claims or send instructions.
- Stored event: schema version 1, policy version 1 or 2, authenticated organization and actor, case/request IDs, server review day, monotonic revision, and validated payload. Enrollment is revision 1. Actor is historical metadata rather than current permission. Store must prevent updates to these records. Replaying a valid event stream is deterministic; it is not cryptographic proof that the event was authentic.
- Identical retry by the same actor with the same request ID/payload returns the original receipt and latest projection without another event, including after a later case advance or day change. Reuse with changed payload or actor fails. A new request with stale expected revision fails. Idempotency is scoped per case/workspace, not a blanket cross-case receipt allocation mechanism.
- Case reconstruction refuses malformed, duplicated, mixed-tenant, out-of-order, backdated, unsupported-version and oversized histories. The service compares the returned event count with an independent authoritative head revision, preventing valid-but-truncated tail reads. Version 1 transition semantics must stay available if future policy versions change. Do not retroactively reinterpret approved history.
- The pure workflow is not a trust boundary. It receives already reviewed operator attestations. Real evidence/receipt storage must resolve scoped evidence references and independently verified sources, not interpret a string as proof of funds or contact permission. No send capability is added.

## Durable adapter requirements (before connecting to real data)

`CollectantRepository` has scoped `read` and `transact` operations. Both must check **current** workspace membership and role. Read the head and complete ordered history from one consistent database snapshot. `transact` holds the required serialization/CAS boundary while calculating the pure plan, rechecks membership, validates exact case/receipt identities, and atomically commits event + new head + enrollment source key. The adapter must commit before reporting success. For Supabase REST clients, separate HTTP reads and writes are not an atomic transaction: use a reviewed transactional database operation or a server-owned transactional connection with scoped authorization. No service-role endpoint accepts arbitrary actor or organization input.

Enforce unique `(organization_id, case_id, revision)`, `(organization_id, case_id, request_id)` and scoped canonical source uniqueness. A conflicting source in the same workspace is a review condition, not auto-merge or second enrollment. Source-key normalization currently covers a manually entered payer/reference pair; future durable external identities need an explicit source namespace, verified payer identity, reference normalization and reconciliation with native invoices. Real payment receipts require separate unique scoped allocation and reconciliation controls. Do not combine journal events with old native invoice event tables until M2/M3 identity and history compatibility are validated.

The service contract returns internal projections, not a public DTO. A future authenticated route must resolve the actual active organization and actor from the session, server-side product activation/permissions, bound request size, authoritative review clock, rate limits and safe error mapping; expose only fields needed by the UI. Preserve the native pilot and old accounting paths.

## Validation and next step

The new tests cover strict input validation, replay and multi-actor audit, scoped idempotency, conflicting/stale requests, truncated/mixed/corrupt histories, scoped duplicate source enrollment, revoked membership, and simulated concurrent retry/CAS behavior. The test-only repository uses in-memory atomic sections; it does not prove PostgreSQL row locks, RLS or concurrent process safety. The allowlisted preview offers [optional browser storage for fictional histories](stackivo-collectant-workflow-preview.md#saved-samples-and-review-dates).

Next application increment: implement structured evidence assessment for Reviewer (source references, evidence gaps and contradictions) and a deterministic payment-match proposal for Verifier (claim vs receipt, exact currency/amount and ambiguity). Keep these as non-executing capability contracts independent of case writes. Any LLM-assisted extraction must reuse existing model evaluation/consent gates. Later connect the repository only after the database rehearsal and review.

## Recovery events

The first refusal or referral command upgrades the case to policy version 2 for all following events. Replay rejects a downgrade. A historic version 1 referral closure remains closed. New actions require a review owner and date to record a referral. Declining or ending a referral leaves cash, dispute and contact restrictions intact. Refusal amounts are observations at the time of the statement, never ledger adjustments.
