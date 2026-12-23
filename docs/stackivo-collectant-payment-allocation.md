# Collectant payment allocation transaction contract

Date: 6 December 2026. Code-only reference transaction for external receivables. No live bank connector, native ledger mutation, new migration or production deployment.

## Payment allocation sequence

1. A scoped trusted repository reads the complete case journal and evidence journal plus authoritative independent heads, target case and competing cases, posted bank credits, claims, source record versions and existing allocations. The registry must cover all native/manual/external payment paths and reversals; old manual receipts must be reconciled first. Incomplete or over-limit snapshots fail closed, never silently truncate.
2. `prepareAllocation` reconstructs both journals and checks identity, remaining balance, closed state and evidence conflicts. Payment reports and contact restrictions remain holds on communication but do not alone prevent recording a separately supported receipt. Missing/conflicting substantive evidence prevents allocation. Verifier must produce one exact, unambiguous posted-credit match.
3. The proposal fingerprint binds workspace, case and evidence heads, account, transfer, immutable source version, payer, invoice, posted time, claim, amount, currency, remaining balance and review day. The digest identifies the review subject; it is not an approval token. The requester supplies only case/request ID, expected heads, fingerprint and explicit review reference, not a financial amount or actor.
4. In one repository-owned transaction, `planAllocationCommit` replays and recomputes everything. The adapter rechecks membership, account ownership, actual reviewed independent receipt evidence and operator review reference; source version and complete registry are revalidated. Reject a changed source/claim/amount, stale view or prior allocation. No AI or arbitrary tool execution is involved.
5. Return one commit plan: scoped allocation registry row, linked allocation/review receipt (with reviewed-bank provenance), and a version-1 case `receipt` event. Commit all rows and head changes atomically or none. The old case reducer still labels cash as operator-attested; the separate allocation record supplies provenance, not independent verification of the whole balance. A receipt invalidates prior action approval through the existing reducer; a pending payment claim or dispute remains separate until explicitly reconciled.
6. A repeated exact request by the same actor returns the original committed receipt only if the canonical case event and unique allocation row exist. Conflicting requests fail. A different request cannot consume the same account-scoped transfer. Ordinary case service commands cannot use the reserved allocation-linked reference namespace.

## Implementation

| Module | Responsibility |
|---|---|
| `collectant-allocation.ts` | Strict request schema, fresh snapshot check, match proposal/fingerprint, atomic commit plan, committed retry integrity |
| `collectant-allocation-service.ts` | Internal server-owned scope/clock and repository transaction interface |
| `collectant-service.ts` | Reserves allocation-linked identifiers against ordinary manual receipt submission |
| `collectant-allocation.test.ts` | Partial/full results, no mutation on preview, duplicate/mismatch/reversal rejection, changed source/head, authority denial, exact retry and simulated atomic transaction |

## Durable implementation requirements

The repository contract is not a SQL implementation. Use one reviewed transaction and database uniqueness across organization/account/transfer identity and scoped request ID; synchronize ordinary ledger/receipt writers, case and evidence heads, credit/source versions and allocation rows. Never implement a sequence of independent Supabase REST writes. Check any legacy manual receipt/reference or already-posted native payment before allowing an external allocation. If the verified bank receipt later reverses, do not erase the allocation or add a negative fake receipt: use a distinct reviewed correction/reconciliation workflow and suspend relevant proposals. Reversal, multi-credit/split-credit and cross-currency allocation are excluded initially. Real source/account access, immutable source identity, source completeness, permissions, concurrency and rollback require isolated database testing.

This reference code has no API route or UI write path. No amount supplied by an LLM or caller can become an allocation. The synthetic specialist lab still shows proposals only. Do not claim bank verification, payment settlement or recovery effectiveness based on these tests.

## Next gate

The [supervised manual intervention proposal/completion contract](stackivo-collectant-supervised-interventions.md) is now implemented with exact case/evidence revision-bound approval and actual-action receipt (not autonomous outbound sending). Next prioritize real persistence and end-to-end pilot integration on an isolated database: M2/M3 rehearsal, transactional case/evidence/receipt adapters and controlled native/external user acceptance. Further specialist features are secondary to verified recoveries and reduced effort.
