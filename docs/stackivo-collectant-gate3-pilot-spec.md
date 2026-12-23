# Collectant product specification and pilot runbook

8 December 2026. Builds on the [standalone product specification](stackivo-collectant-product-spec.md), [resolution research](stackivo-collectant-gate1-research.md), [legal and operating boundaries](stackivo-collectant-gate2-legal-operations.md), and [pilot measurement protocol](stackivo-collections-pilot-protocol.md).

## Product scope

Collectant helps independent businesses in India protect payment on upcoming engagements and resolve outstanding commercial service invoices. The creator or studio chooses the route for each engagement. For an outstanding invoice, they bring a Stackivo invoice or an invoice issued elsewhere, confirm the balance and terms, and see the next action, the person responsible, and the date for review. For upcoming work, they can compare usual terms, an advance, payment at handover, and an eligible funded milestone. Both routes reuse the same engagement context when available. Collectant can be activated with a single Stackivo account and a minimal workspace. The Invoices, Clients, Contracts, Meetings, and Analytics products are optional. IVO can surface case updates and proposed actions. The payer can work through existing business email and payment channels without a Stackivo account.

| Capability | Owner | Delivery sequence |
|---|---|---|
| Diagnose, assemble evidence, track commitments, reconcile receipts | Collectant with creditor confirmation | First supervised pilot |
| Resolve documentation and approval problems, support payment arrangements | Creditor with a reviewed action. A supervised operator can participate when separately authorized | First supervised pilot within agreed scope |
| Support explicit refusal, disputed balances and silent payers through review and any authorised handoff | Collectant coordinates with the creditor and, if engaged, an independent professional | Pilot includes refusal at intake, evidence review, options, simulated handoff and subsequent receipt tracking. Live referral requires a vetted route and specific consent |
| Reduce the unsecured balance on future work with advances or funded milestones | Creditor and payer agree to terms. A qualified partner handles any held funds | Separate prospective experiment |
| Finance accepted eligible invoices | Financing provider | Separate feasibility experiment |

## Standalone intake and follow-up decisions

Start at **Bring an invoice**. Accept a document or manual entry. Prefill from an authorized source where available and ask the user to confirm the payer, reference, currency, balance, and payment terms. Capture a case-scoped payer name and optional business contact inline. A saved Clients record, an issued Stackivo invoice, and a contract upload are optional. An unknown due date or payer role can enter review. Confirm the relevant facts before calling a balance overdue or proposing contact.

Ask for context in short prompts based on what changes the next action. Carry answers forward with their source and date. Let users report uncertainty and save a case in progress.

| What Collectant needs to know | What it changes |
|---|---|
| Who agreed to pay, who approved the work, and who handles payment | Distinguishes the contracting party from the approver or intermediary and identifies an appropriate contact |
| Was the work delivered and accepted, and did finance receive or reject the invoice? | Establishes whether to gather delivery evidence, confirm receipt, fix an exception, or ask about the payment run |
| What has already been tried, what did the payer say, and did they give a date or claim payment? | Prevents duplicate contact and distinguishes waiting, a missed commitment, a dispute, and reconciliation |
| How has this payer handled previous invoices with this business, and what does the user want to preserve or avoid? | Adjusts the proposed next step using dated observations, accepted channels, and relationship preferences |

Record behavior as observations, such as two previous invoices paid after finance approval, a missed commitment, or a preferred approver. Keep seller reports, payer statements, documents and verified receipts distinguishable. Missing history stays unknown. Use observations within the authorized workspace and weigh more recent, relevant evidence. A prior late payment alone does not establish intent, liability, or a reason to escalate.

Collectant selects a proposed action, explains the facts and uncertainty behind it, and gives the user an alternative where one is useful. The creator or studio can approve, edit, defer or select another route. Collectant can prepare drafts and schedule internal reviews. User approval applies to the specific outbound action under the supervised intervention rules. Changes to terms require both parties' agreement. Settlement, escalation and external sharing require specific authorization. A dispute or reported payment pauses relevant contact while the updated evidence is reviewed.

## How the Stackivo products connect

Share authorized references and case events across products. Each product retains ownership of its own records. The same invoice keeps its existing document and ledger, and Collectant owns its case and intervention history. Adding another product should make it possible to link the existing case and reuse confirmed data without restarting intake or changing who can see the case.

| Product | Contribution to Collectant | What becomes available through the connection |
|---|---|---|
| Invoices | Issued invoice, due terms, balance and ledger events | Authorized users can open the related Collectant case. External invoices remain external references unless explicitly reconciled with a native record. |
| Clients | Confirmed business identity, payment contacts and workspace-specific history | A user can link or save the payer later and see authorized case history on the client record. Review ambiguous matches before linking. |
| Contracts and proposals | Agreed payer, payment milestones, acceptance criteria and delivery terms | Confirmed terms prefill protection or resolution. If sources disagree, ask which version applies and retain the previous evidence. |
| Meetings | Authorized notes about approvals, blockers or payment commitments | The user can confirm a relevant excerpt for the case. A meeting statement remains distinct from a confirmed amendment or cleared payment. |
| Analytics | Existing reporting and cohort views | Report exposed amounts at handover, blocker resolution, time to cleared cash and verified payments from shared case events. Count each receipt once. |
| IVO | Optional access to the same authorized case context | Show evidence-linked recommendations and pending decisions using the existing approval flow. |

Acceptance example. A Collectant-only user brings an external invoice and records a confirmed payment-run date. Later they activate Clients and link the payer to an existing client. The same case and commitment are visible through the authorized link, with the invoice source and original history preserved. If an existing native invoice also matches, require explicit reconciliation before sharing its balance or cash events. An unresolved duplicate, revoked access or a conflicting payment record calls for review before contact or reporting.

## The intervention is the product

At intake, confirm the creditor, contracting party, authorized finance recipient, original currency, contractual timing, balance components, delivery and acceptance evidence, and previous actions. Capture agency or buyer statements as reported until corroborated. Separate agreed credit periods from actual overdue days. Preserve the native invoice and ledger as the source of truth. For external invoices maintain a scoped, deduplicated reference with dated balance observations and provenance.

An intervention record contains the blocker and evidence, named owner, required authorization, exact action or artifact, expiry or next review date, expected response, fallback, and actual completion evidence. Start with the blocker that can be verified and changed. Reassess when a new fact, dispute, receipt, or promise changes the case.

| Case | First intervention | Evidence the step worked | If it stalls |
|---|---|---|---|
| Vendor setup, PO or invoice rejected | Identify the exact exception with the authorized finance contact. Obtain the approved correction or required document | Payer confirms the corrected item was accepted for processing | Record the remaining exception and its owner. Review the correction scope |
| Approval or payment run pending | Confirm the accountable approver, the outstanding approval, and expected payment date | Confirmed approval or a dated payment commitment. Reconcile cash separately | After a missed commitment and receipt check, review a bounded follow-up with the authorized owner |
| Agency awaiting the brand | Verify the contractual payer. Ask the agency finance owner which approval or dependency is blocking payment | Specific blocker and commitment from the authorized party, followed by the creditor's receipt | Reassess the agreement and available options. Brand outreach needs its own authority and factual basis |
| Delivery, balance, or scope disputed | Pause payment requests on the disputed obligation. Assemble the agreed scope, versions, delivery and acceptance record, and the counterparty's position | Documented agreement on disputed facts or an approved professional handoff | Route to case review with the open questions and allowed options |
| Payer acknowledges a cash constraint | Compare an approved instalment proposal with the current terms, accounting for time, likely net cash, and concessions | Creditor-authorized agreement and matched instalments | Reassess after a missed payment. Agreement changes and releases need separate approval |
| Payer unresponsive | Review evidence, contact permissions, prior attempts, case age, and economical options. Offer a bounded escalation or scoped referral where appropriate | Substantive response, accepted handoff, or a recorded decision to close unresolved | Stop after the approved limit, objection, or loss of authorization |
| Payer says it paid | Pause collection activity and match the receipt by amount, currency and reliable transaction evidence | Verified cash allocation, partial or full, and updated remaining balance | Escalate an ambiguous or reversed allocation to review |

Approval, transmission, payer response, promise, settlement agreement and cleared cash are distinct events. Consent for one action does not carry over to another. A stale balance, changed recipient, dispute, payment claim, revoked permission, or conflicting reminder ownership triggers review before further contact. The detailed application contract is in [supervised interventions](stackivo-collectant-supervised-interventions.md).

## Small claims and partner evaluation

Test two economical steps before any costly intervention. First, resolve a concrete payable exception using the creditor's existing channel. Second, prepare a compact, reusable case pack so a professional can quote without duplicating intake. The case pack includes an evidence index, timeline, confirmed and disputed amounts, known deadlines for professional review, attempts already made, and approved disclosure scope. Share it only after the creditor selects a route and approves the purpose and contents.

For each candidate, obtain written eligibility and all-in cost quotes at ₹5,000, ₹10,000, ₹35,000 and ₹1 lakh. Test an individual creator, a sole proprietor, an undisputed invoice, a disputed invoice, and an unresponsive payer. Ask about minimum claim, geography, payer participation, fixed and contingent charges, withdrawal charges, taxes, payment destination, typical time by stage, complaints, consent, and evidence retention. Counsel reviews roles and fee terms under the Gate 2 scope.

| Route to evaluate | Published evidence and remaining question |
|---|---|
| Pre-legal recovery, Debitura as a benchmark | Public eligibility lists a default USD 100-equivalent minimum, with substantially higher minimums in some partner-match situations. Confirm Indian availability, applicant status and real quote. [Eligibility](https://support.debitura.com/en/articles/13907537-clients-case-requirements-eligibility-criteria) |
| Online dispute resolution, JustAct and other provider candidates | JustAct publishes mediation rules covering a prior agreement or party agreement. Confirm availability and economics for an individual claim and the path when the payer stays silent. [Mediation rules](https://justact.co.in/mediation-rules) |
| Funded milestones, bank-backed partner candidates | Castler describes milestone escrow mechanics. Verify the underlying entity, merchant eligibility, approval and dispute conditions, pricing and release flow for creative services. [Milestone escrow](https://castler.com/learning-hub/milestone-escrow-ensuring-secure-and-transparent-payments) |
| Funding, RXIL or another TReDS platform | RXIL describes counterparty acceptance and registration of both parties. Verify the exact buyer, qualifying seller and receivable before evaluating cost. [RXIL FAQ](https://www.rxil.in/faqs/) |

Compare each paid step against continued usual practice over the same time window. Estimate additional cleared cash after discounts, then subtract incremental fees, taxes on fees, and time cost. Show low, central and high scenarios using explicitly labelled assumptions. Under a full-or-zero incremental recovery illustration, a ₹2,000 cost needs roughly a 20 percentage-point increase in recovery probability on ₹10,000 and 5.7 points on ₹35,000 to break even. Partial payments, delays and relationship costs change that calculation. These are decision examples rather than vendor quotes or measured probabilities.

## First supervised cohort

### First two pilot sessions

Treat Akankshaa and Chrom as prospective first participants. Confirm case-specific consent and whether each has an active case they still want to pursue. Ask for one invoice and only the evidence needed to establish the balance, payer and last known blocker. If a case is closed or no longer suitable, replay it with permission or use a current alternative. Keep replay outcomes separate from live cases.

| Participant | First case to validate | What to observe |
|---|---|---|
| Akankshaa | A current brand or agency invoice with the terms and exchange already in email. Confirm before using the previously reported ₹35,000 case. | Time from invoice to a specific next action, the evidence she has to find, and whether the proposed approach saves her from writing or chasing a finance contact herself. |
| Chrom | A stalled studio balance with a written scope and advance. Confirm balance, delivery or acceptance evidence, contact authority and whether the studio wants to resume. | Whether Collectant can reconstruct a useful record and help the studio decide to act, wait, refer or close. Capture the effort involved even if the claim stays unresolved. |

Before giving live access, rehearse each journey with synthetic data and check standalone entry, saved evidence and progress, case holds, human action approval and outcome recording. If external live intake is still pending, offer a consented supervised walkthrough or restricted manual pilot under the established protocol and identify which steps depend on staff. Share a concise pilot scope and gather baseline effort. End each session with an agreed next action or deliberate hold, an owner and a review date. Recheck effort, plan changes and outcome at the protocol checkpoints. The first two sessions test usability, trust and operational feasibility. The larger cohort tests repeatability across payer patterns.

### Wider cohort

Use the first 10–15 eligible cases as a feasibility cohort within the wider [pilot protocol](stackivo-collections-pilot-protocol.md). Include routine payable exceptions, a stalled or ghosted case, and agency dependency. Recruit across payer relationships and keep difficult and unresolved cases in the cohort. Start with eligible native cases only where existing pilot prerequisites hold. Use consented, restricted manual records for external cases until the external intake and evidence path is verified. Use Akankshaa and Chrom as case patterns. Ask for fresh, case-specific consent and evidence before enrolling either as a participant.

1. Screen and freeze a baseline. Record claimant authority, evidence quality, balance and currency, overdue age, payer-group ID, prior contacts, case path, and usual practice. Keep cases missing a prospective baseline in the discovery set.
2. Assign by payer relationship where practical to reduce spillover. Record allocation in advance and use concurrent usual-practice cases if assignment is infeasible. User-led payment efforts continue. Record cohort selection and follow-up coverage.
3. Complete an approved action or record an explicit hold with a review date. Capture elapsed time, creditor minutes, operator minutes, and the payer response. Flag and suspend affected activity on unauthorized contact, exposure, or incorrect assertions.
4. Review at 14, 30 and 60 days. Separate independently matched cleared cash, ledger attestation, missing outcomes, write-offs, TDS, credits, refunds and reversals. Report outcomes by currency, cohort, and blocker, with comparison limitations and operator costs.

The primary user outcome is cumulative hands-on creditor minutes per enrolled case through day 30, including intake, evidence review, approvals, sending and payment checks. Compare with usual practice for similar cases and report follow-up coverage and unresolved or abandoned cases. Day-30 cleared cash relative to the enrolled collectible baseline, time to receipt, operator minutes, intervention cost, errors and complaints accompany the primary measure. Only describe a payment as incremental if the study design supports that attribution. Before scaling, look for repeatable blocker removal across payer relationships and credible cost per resolved case. A small feasibility cohort supports learning and a follow-on trial.

### Restricted intake and review templates

- **Intake.** Case ID, source type and reference, approved purpose and consent, payer-group ID, obligor/agency relationship, currency and due-date source, collectible balance and evidence grade, delivery/acceptance status, last attempt, current blocker, verified recipient/channel scope, and baseline date.
- **Intervention.** Decision date, source references, owner, approval and expiry, action, fallback, action receipt, payer response, next review date, creditor minutes, operator minutes, and fees.
- **Outcome.** 14/30/60-day status, cleared cash and verification type, attested cash, non-cash adjustments, reversals, missing evidence, unresolved reason, complaints, and cost. Store sensitive artifacts with restricted case access.

## Reuse and release checks

| Deliverable | Existing pieces to reuse | Release evidence |
|---|---|---|
| Native case and payment history | Invoice ledger, case journals and pilot baseline | Isolated migration rehearsal and native parity for cases, history, payment and deletion |
| Independent external intake | Existing source-neutral design, scoped evidence and case review | External invoice enters without a native invoice, tax profile or CRM record. Duplicate external references cannot open duplicate outreach |
| Supervised resolution | Reviewer evidence lifecycle, Verifier allocation proposals, intervention approvals and receipts | Repayment claim pauses contact, changed facts invalidate approval, actual action can be recorded once, and legacy reminders cannot duplicate it |
| Handoff and closure | Existing case timeline and closure records | Case-specific permission, complete evidence manifest, confirmed partner assignment and disposition. Referral remains separate from payment |
| Future protection | Contracts, invoices and existing payment integrations where qualified | Successful real payer adoption, verified funding and release/dispute paths, and partner and legal qualification |

Keep the first delivery narrow enough to test the full loop from existing invoice to verified receipt. Judge the outcome on whether the team can repeatedly resolve a real blocker and whether users gain enough cash or time to support the operating cost. Partner fit, live recovery performance, and payer adoption are open research questions.
