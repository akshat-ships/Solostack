# Collectant supervised intervention contract

Date: 6 December 2026. Application-only final supervised action contract before persistence integration. No message transport, automation, actual outreach or production database change.

## Sequence

1. Scoped repository reads complete case and evidence journals and independent heads, authorized relevant contact route/reference/version, payment balance/currency/version and reconciliation status, and legacy reminder ownership. Any missing permission, objection, incomplete repayment evidence or conflicting ownership stops proposals. The contact reference is opaque; this layer has no address or sending capability.
2. `prepareIntervention` uses the journal-based Collectant resolution planner. Only a current eligible manual communication proposal can be reviewed. Review tasks, paused/closed cases, unresolved claims/evidence, cooldown, future promise, contact objection and exhausted follow-up budget cannot become intervention proposals.
3. Approve with explicit reviewed reference and exact proposal fingerprint. The fingerprint binds both heads, action, contact route/version, payment version, remaining amount/currency and review day. Source metadata and actor are server/repository-owned. The repository confirms the actual relevant route, permissions, current ownership and reviewed scope. Approval creates an immutable linked record and one existing version-1 `approve` event. No send, cash change or follow-up attempt is recorded by approval.
4. Record manual action completion only after an authorized actual-action record exists. The same reviewing actor must submit the exact approval ID, current heads and actual-action reference. Re-read both journals and the source versions; any change invalidates the approval. The adapter resolves the actual record, confirms performed action and recipient/channel against the approved scope, confirms its timestamp is after approval and not in the future, and verifies permission for the action. Approval expires on review-day change. The request cannot provide its own timestamp, action or recipient. No dispatch occurs; this is recording an action already performed by a person.
5. Commit one linked intervention completion receipt and version-1 `complete` event in the same transaction. Only then does the existing reducer consume a follow-up attempt and clear approval. Cash, dispute state and payment claims remain unchanged. Exact retry returns the original receipt; a different request cannot reuse approval or actual action identity. Ordinary server case submission cannot bypass the new approval/completion path. The synthetic browser lab retains its existing simulated workflow.

If an action was actually performed but the case changed before recording completion, do not falsify the current approval or silently drop the incident. A separate historical action audit/reconciliation workflow is required; this strict initial completion path refuses it. No repeated action or automatic retry is authorized. Maintain the contact objection stop across all surfaces; no unrelated recipients or bypass channels. Legacy reminders must have coordinated ownership before any real manual intervention is considered.

## Code and integration

| Module | Responsibility |
|---|---|
| `collectant-intervention.ts` | Prepare scoped proposal, fingerprint approval and exact completion, verify history and idempotent receipt |
| `collectant-intervention-service.ts` | Internal server-owned scope/clock, repository-owned approval and actual-record checks, atomic transaction plan |
| `collectant-service.ts` | Blocks generic server approval/completion and reserved intervention references |
| `collectant-intervention.test.ts` | Approval versus action, protected restrictions, stale source/heads/day, actual evidence sequence, idempotency and simulated transaction |

The future database adapter must scope all reads and re-check membership and authority in the transaction, lock/CAS both heads and source versions, verify complete contact/payment history, and atomically commit unique request, approval completion, actual action identity and linked case event. No separate Supabase REST writes or LLM tools. An authorized actual-action reference must be resolved against real source data; a caller's string alone is not evidence. The in-memory fixture demonstrates application logic, not production database concurrency, RLS, source correctness or delivery behavior.

## Next priority: real integration, not new prototypes

The offline Collectant, Reviewer, Verifier, evidence, allocation and supervised intervention application contracts are now in place. The next milestone is to validate the M2/M3 migration against an isolated database, build transactional repository adapters for actual case/evidence/allocation/intervention data, preserve native invoice behavior and integrate the supported workflow into the authenticated UI. Keep external intake and any communications gated until tenant isolation, actual receipt matching, permissions and legacy ownership are proven. Do a small real supervised cohort and measure time to actual intervention, independently evidenced cash, unresolved cases and effort. Model qualification and provider review remain separate. Do not expand the agent catalogue before this loop produces evidence of value.
