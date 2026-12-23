# Collectant operating architecture

10 December 2026. Design review for how Collectant works within the [Stackivo architecture](stackivo-system-architecture.md). Extends the [technical design](stackivo-collectant-technical-architecture.md) and [supervised pilot specification](stackivo-collectant-gate3-pilot-spec.md).

## Product and execution decision

Collectant owns the work queue for an unpaid invoice. It identifies the best next step supported by the available evidence, prepares the work, and revisits the plan when a payment, reply, deadline or decision changes the case. Its main outcome is lower hands-on collection effort. The creator or studio retains control over client contact, commercial commitments and escalation. They can start with an external invoice and keep their other systems. A native invoice gets the same case workflow through its authoritative ledger.

Use a versioned plan with **one current decision** and a few conditional branches. A real reply or receipt selects the next branch. A scheduled review prompts a fresh decision. This lets the user see what Collectant will do if finance replies, misses a commitment, or disputes the work, without approving future messages whose facts may change. Keep distinct cases per obligation. Coordinate activity by payer and contact to avoid sending competing requests about related invoices. A multi-invoice message would require a separately reviewed action on all referenced balances.

## What already exists and what it proves

`collectant-workflow.ts` and `collectant-resolution.ts` already derive a next task from case state and evidence. The workflow preview requires a due date and positive balance up front and treats its recorded receipts as operator attestations. The specialist modules add evidence review and conservative allocation proposals. `collectant-intervention.ts` binds an approved action to case and evidence revisions, contact version, balance and review day, and records a separately evidenced manual completion. These are valuable building blocks for the application contract.

The preview leaves several decisions open. Real intake must tolerate incomplete facts before a case becomes actionable. A plan must persist why the current step was selected and keep prior decisions. A manual send recorded after the case changes still needs an honest historical receipt. Durable transactions, source-backed integrations, scheduled reviews and manual action reconciliation require verification in an isolated workflow. The [M2 rehearsal](stackivo-collectant-m2-rehearsal.md) remains a prerequisite for changes to native case persistence.

## Case flow and sources of truth

| Stage | Collectant's work | User decision or check |
|---|---|---|
| Intake | Create a draft from a workspace invoice, external document or manual entry. Suggest payer, currency, due-date basis, balance and duplicate matches. | Confirm what is known. Save with missing facts. Activate collection only after the relevant balance and obligation are understood. |
| Diagnose | Compare terms, delivery, invoice submission, payer response, promises and receipt claims. Ask the highest-value missing question. | Confirm material conflicts and sensitive evidence. A seller report or document extraction remains labelled by source. |
| Plan | Choose a supported intervention, name who can unblock payment and show what outcome would demonstrate progress. | Approve, edit or defer the proposed next action. Changes in terms or money require a separate decision. |
| Act and wait | Prepare the corrected document or communication. Record the actual authorized intervention and set a review for a reply, promised date or payment event. | The creditor sends through their normal channel in the initial design and records or links what happened. |
| Reassess | Re-read current facts when a review comes due or evidence arrives. Show a revised action or explain a hold. | Resolve disputes, ambiguous receipt matches or other changes that require judgment. |
| Track referral or close | Record the referral owner and review date separately from cash, withdrawal or explicit unresolved closure. Preserve the reason and evidence. | Confirm material settlement or external sharing. Closing a case does not erase its unpaid balance. |

Store workflow, financial and action states separately. For example, a case can be **waiting on payment verification**, still have **₹25,000 outstanding**, and have one prior message **recorded as sent**. A payer claim, promise, transfer reference, bank receipt, withholding and credit are distinct facts. Native cash remains in the invoice ledger. External cash needs a scoped, source-linked observation with its verification basis. Correct with a new observation or reconciliation event. Reversal of a receipt triggers review and cannot reactivate a previous send approval.

## How Collectant chooses the next action

Read all current holds before ranking actions. Revoked authority, a closed case, a contact objection, a dispute or a reported payment limits the case to the applicable internal work. Unknown obligor, due date, disputed balance or unverified contact produces a review question. A live promise or response window schedules a review. Otherwise, select an eligible intervention based on the confirmed blocker, the person able to resolve it, seller preferences, and the cost and relationship impact of the available choices. Each recommendation cites the facts it used and labels missing evidence.

| Confirmed situation | First useful action | Progress evidence |
|---|---|---|
| Missing PO or rejected invoice | Obtain the exact rejection and prepare the correction or request for the buyer's owner. | Confirmation that the exception was removed or the corrected invoice accepted. |
| Approval pending | Identify the approver and ask which approval or document remains before the payment run. | Named owner, confirmed approval, or dated payment commitment. |
| Agency says the brand has not paid | Confirm the contracting payer and ask the agency what condition currently blocks its payment. | A documented dependency or agency payment commitment. |
| Promised date missed | Check receipts and changed terms. If the amount remains due, prepare one follow-up to the authorized owner. | Substantive response, updated commitment or a documented review decision. |
| Explicit refusal, including at intake | Suspend routine requests. Preserve the exact position and scope. Follow the [recovery plan](stackivo-collectant-end-to-end.md) with independent contact and financial checks. | Changed payer position, approved route, accepted professional engagement or verified funds, each tracked separately. |
| Payer silent and work already delivered | Assemble the evidence and compare a bounded commercial route, a qualified handoff, and unresolved closure. | An authorized next step with cost and owner, or an explicit stop decision. |

Use typed policy for action eligibility, conditions, timing and financial arithmetic. Use AI for extracting candidate facts from authorized material, identifying the questions that matter, and drafting communications from eligible proposals. A human can use the same case flow with the model disabled. Routine internal tasks such as scheduling a review and preparing a draft can proceed under scoped access. A commercial message, settlement, changed terms and evidence handoff retain separate approval boundaries. Use workspace-specific payment history as context. A history of delay does not establish intent or override the current agreement.

## Approval, timers and changes during execution

- A plan records the case, source versions, next step and trigger, owner, expected result and material holds. Keep reviewed and completed steps in the case journal. Compute proposed future branches from current inputs.
- Approve the exact action and recipient on the current case, payment, evidence and contact versions. Keep the approval, performance and result separate. A review job rechecks the current case once for that trigger. Duplicate or delayed jobs cannot create duplicate follow-ups. Legacy reminders and Collectant require a clear communication owner when both see the same invoice.
- Use the existing manual intervention contract as the first execution boundary. If a user actually sent a message and a payment claim arrived before they recorded it, retain the historical send with its provenance via a reconciliation path. A stale send approval remains unusable. If the send cannot be confirmed, show it as uncertain and require review before any repeat contact.
- Consider direct sending later only with an execution contract that defines dispatch receipts, ambiguous provider results, cancellation and revocation behavior. An approval may be revoked before dispatch. A dispatch already completed has to be recorded as a historical event.

## Walkthrough and design acceptance

An agency owes a studio ₹35,000 on an imported invoice. The studio confirms the payer and terms. Finance says the PO is missing. Collectant prepares the request for the right contact and the studio approves and records the send. Finance then promises Friday. The case waits. A payer reply claims it already transferred the money, so the scheduled review switches to payment verification. A supported ₹10,000 receipt leaves ₹25,000 outstanding. The remaining amount gets a fresh decision. A later Clients link preserves the same case and balance.

Before physical design, prove that the proposed contracts can represent that trace, plus a genuinely stalled case. Test incomplete intake, conflicting dates, receipt duplication, claimed versus cleared cash, a stale approval, a send executed before the case changed, payer-level contact conflicts, and preservation of original source history after connecting Clients. Measure creditor minutes including setup, looking up information, approvals and reconciliation. Track operator minutes, verified cash, unresolved cases and contact objections alongside them.

**Recommended design boundary.** Start with invoice-level cases, a versioned next-action plan, work preparation, scheduled internal reassessment, and supervised execution. Retain the separate payment-protection path in the product architecture. Direct sending, standing authorizations, financed or funded payment flows, and multi-invoice execution depend on separate evidence and execution design. A responsive payer blocked on paperwork and an old disputed balance should use the same case foundation with different actions and outcomes.
