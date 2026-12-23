# Collectant specialist capability increment

Date: 6 December 2026. Implements read-only structured Reviewer, Verifier and Collectant resolution planning as independent code modules. No database migration, live bank integration, external communication, model invocation or UI release in this increment.

| Module | Purpose |
|---|---|
| `collectant-reviewer.ts` | Bounded scoped evidence schema, recovery evidence requirements, conflicts and reviewed vs candidate references |
| `collectant-verifier.ts` | Conservative posted-credit allocation proposal with exact identity, currency, amount, time and duplicate checks |
| `collectant-resolution.ts` | Combines evidence and match assessment with existing deterministic workflow task without changing version-1 event replay |
| `collectant-capabilities.test.ts` | Synthetic acceptance cases, including negative cases and unchanged balances |

## Reviewer

Evidence is structured and source-linked; each row has organization, case, recorded revision, source reference/kind, review state and typed fact. A trusted future adapter must resolve those references from actual authorized evidence. Model candidates cannot alone satisfy required evidence. For recovery, require obligor, agreement and delivered/accepted work references. Flags include wrong payer, contested delivery, due-date or balance conflict, contact objection or dispute report. Do not clear a newer document request with an older acknowledgment. Upstream payment state is only a reviewed report, never creator cash. A reviewed dependency can proceed to the existing supervised coordination policy; unknown dependency requires review. All outputs are advisory, not legal findings or independent factual verification. Contradictory and restrictive historical evidence remains conservative until a separate authorized supersession/review lifecycle is implemented.

## Verifier

Consumes a trusted scoped case snapshot, optional payer claim, paid-bank-credit candidates, competing case snapshots and existing allocation registry. Proposes a single allocation only when one posted bank-import credit can be corroborated by exact payer ID and invoice reference, a stable account-scoped transfer reference, exact currency and (if claimed) amount, and posting timestamp strictly after enrollment and no later than the as-of instant. A claim reference alone, amount alone, or another ledger's existing entry cannot establish allocation. Duplicate transfer/reversal, ambiguous candidate/case, prior allocation, overpayment and mismatched currency/amount/identity route to review; partial and full matches remain proposals. No native ledger changes and no cash increment. Deliberately abstains from split credits, multiple candidate transfers, missing references and cross-currency matches.

Bank posting timestamp is the actual transaction posting time, not import time. The adapter must verify source metadata, account ownership, complete competing case/credit/allocation sets, freshness and no missing reversal rows. These are internal assessment inputs, not user-supplied proof of payment. Do not expose raw schemas as public write APIs. Future accepted allocations require independent evidence review, exact source uniqueness and atomic re-read/commit with a durable ledger or external observation. Limits are bounded; if the real set exceeds limits, return incomplete/review rather than silently truncate.

## Orchestration

The planner derives review context from the case, checks verification scope/revision/currency/balance/reference against that case, and preserves closed status. Evidence holds and payment allocation reviews supersede a proposed communication; unresolved evidence may turn a proposal into an internal task. It returns new advisory output, never changes the case journal or authorizes action. Existing preview continues its version-1 deterministic workflow. This read-only planner must be connected through a reviewed scoped adapter before any real-product use.

## Next steps

The [fictional specialist assessment preview](stackivo-collectant-specialist-preview.md) is now implemented. Next integrate the existing bounded AI extraction gate as a **candidate-only** source for Reviewer. Design authenticated evidence review and supersession semantics, actual receipt allocation transactions, and outcome measurement before real use. No Groq key needed for deterministic assessment; optional model extraction stays under the existing consent/qualification gate. M2/M3 database validation remains outstanding.
