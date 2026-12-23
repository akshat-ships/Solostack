# Collectant — standalone product specification

**Decision draft · 6 December 2026.** Builds on the six approved restructure decisions and the [payment pain-point portfolio](stackivo-payment-pain-portfolio.md). Continuing into specification is not approval to implement new agents, alter commercial terms, or enable production outreach. Existing supervised native-invoice pilot may continue under its own gates.

## 1. Product contract

**Target customer:** Indian freelance professionals, creators and small agencies with a genuine outstanding commercial payment, including customers who invoice outside Stackivo.

**Job:** Take ownership of the administrative work surrounding an overdue payment, identify and resolve its actual blockers, supervise an appropriate next step, and track the outcome without forcing the creditor to chase continuously. If a resolution path is unavailable, explain why and support an authorised handoff rather than fabricating progress.

**Acquisition promise (hypothesis):** Bring an overdue invoice. Discover what is blocking your payment and manage the next steps in one place. Do not claim guaranteed recovery, independent legal authority, or that an AI has verified money without ledger/bank evidence.

**First useful result:** a reviewed diagnosis and concrete next task with responsible party, supporting evidence, authorization status and a review date. A message draft, opened dashboard, or accepted recommendation alone is not a resolved payment. The value is completion of an intervention and verified cash/effort outcome.

**MVP boundaries:** one Stackivo login and workspace, independently accessible Collectant, native and manually referenced external receivables, single-invoice cases, manual evidence and supervised communication. No forced native invoice creation, mailbox-wide read access, autonomous sends, public payer scoring, fund custody, financing, mandatory escrow, multi-invoice campaign automation, or production recovery service before separate qualification. No new pricing decision.

## 2. Journey and product surfaces

These are functional screen requirements, not a visual design or finalized route design. Reuse Stackivo's existing design system and authenticated shell. Suggested IDs/routes remain proposals.

| Stage | Customer sees / does | System result | Exit condition |
|---|---|---|---|
| Problem-led entry | Landing page with one CTA: Bring an unpaid invoice | Safe product intent captured, no sensitive upload on public page | User starts Collectant |
| Sign-in and focused activation | Existing login/signup; minimal workspace identity; optional later modules | Restore approved Collectant destination after auth/onboarding; no forced tax profile for external intake | Active workspace and product intent established |
| Bring receivable | Choose existing Stackivo invoice or external invoice/reference | Native lookup or explicit manual external observation, duplicate check | Creditor confirms identity, currency, amount, due date and source |
| Diagnose | Short structured questions: was work accepted, payer response, dispute, payment claim, dependency, contact permission, last attempts | Establish missing evidence and preliminary case path | Verified owner can correct/confirm diagnosis |
| Case workspace | Outstanding amount, source, case status, timeline, blocker, next action, accountable owner, date | Durable case and review queue; distinguish unknowns and claims | Action is agreed internally or review assigned |
| Intervention | Resolve missing documentation, prepare a reviewed communication, record a promise or manual action; escalate if needed | Actual action receipt, not just review acceptance; factual response captured | Action completed, appropriately waiting, or blocked/escalated |
| Verification and closure | Check actual incoming payment or separately record non-cash resolution | Authoritative ledger or clearly labelled external evidence, partial balance updated; terminal reason | Settled, cancelled, withdrawn, unresolved/handoff, or still active |
| Contextual expansion | Optional use of Invoices, Contracts, Proposals, or Portal for future work | Existing records linked only when the user chooses | Independent Collectant utility remains intact |

### Focused workspace

Proposed main navigation: **Cases**, **Needs attention**, **Outcomes**. Access to Connections/Settings for mandatory permissions. The complete Stackivo workspace remains a separate switch/entry; activation controls presentation, not entitlement or authorization. Retain existing full OS navigation and current users' default landing until the migration plan is approved.

Case list groups action-required, awaiting payer, waiting for confirmed commitment, disputed/verification, paused, referral in progress and closed. The case detail must make the next useful step more prominent than generic metrics. Preserve historical actions and evidence; do not represent unresolved cases as successes. Display the current verified cash balance, reported/disputed claims and due status without conflating them. Do not surface an upsell when a user is trying to resolve a payment.

## 3. Source-neutral external receivable — functional requirements

The customer's starting invoice may have come from another product, spreadsheet, PDF or email. The MVP should accept a manually reviewed external reference and optional supporting evidence, not reissue or duplicate the original invoice. Automatic document extraction is a later, validated convenience; require human review of extracted fields before use.

| Field | Required meaning / authority |
|---|---|
| Workspace, creditor and debtor/payer | Active authorised workspace; user confirms contracting party and payer role. Identity uncertain is allowed only in intake review, never for contact |
| Source and external reference | Native invoice identifier or external system/document reference; scoped dedupe/idempotence; original document is not modified |
| Currency | Explicit original currency; no implicit conversion |
| Original amount and current amount collectible | Native reads existing canonical settlement; external amounts are manually attested with source/provenance and corrected only through review |
| Issue/due dates | User confirms actual contractual due date; missing/ambiguous date routes to review, not overdue classification |
| Prior receipts, credits, withholding, dispute | Independently establish which entries represent cash; distinguish credits, tax and unsettled claims. Do not invent values or count historical receipts as new recovery |
| Evidence references | Minimal relevant original agreement/delivery/invoice and communication references; authorised storage, access and retention; no unnecessary data |
| Contact | Payer's relevant commercial contact, role, channel and consent/authority; verify independently; no inferred contact permissions |

Duplicate detection must warn on source-key collision and plausible duplicated debtor/reference/amount/date. No automated merge or duplicate outbound communication; operator resolves the conflict. If an external record later becomes linked to a native invoice, explicitly reconcile identity and balances; never copy historical ledger cash into a second measurement or generate an invoice number. An external case is not a native tax invoice or financial-accounting entry. The external data observation is a collection reference until reconciled using an authoritative external source or separately labelled operator evidence.

## 4. Three resolution paths, one case lifecycle

Case paths are explainable diagnostic views, not separate records or mutually exclusive products. An agency dependency can become a stalled case; a routine invoice can become disputed. The underlying case remains the same and historical interventions remain intact.

### Collect — recurring overdue or stalled administration

- **Input:** outstanding commercial receivable, due date/balance review, payer response or documented contact attempts, relevant authorised payment contact.
- **First intervention:** identify exact blocker; if missing approval/documentation, determine what is required and who can resolve it. Prepare a task to provide the document or ask for the confirmed payment-run date. Record response and completed action.
- **Payment commitment:** track amount/currency/date against cleared receipts. Don't treat a future promise as payment. Partial receipts update balance; missed promises trigger re-review rather than endless escalation.
- **Stop:** paid/settled, cancellation, pending payment claim, dispute, revoked contact authorization, paused or no viable resolution. Cash shortage may use an explicitly agreed instalment plan requiring user approval; until verified, it remains a proposal.

### Recover — explicit refusals, disputed, ghosted or severely stalled obligations

- **Input:** delivery/acceptance and agreement evidence, confirmed balance, chronology and past attempts, dispute/objection status.
- **First intervention:** Reviewer prepares an evidence sufficiency and resolution-path assessment. It flags missing facts, contradictory terms and possible authorized contact/settlement paths for human review. It does not determine legal merits or guarantee recovery.
- **Resolution:** where a legitimate and appropriate route remains, the creditor may approve a restrained manual escalation or consented professional handoff. The recipient must be appropriate and authorised. If the payer has blocked/discontinued contact or objected, do not circumvent the restriction or contact unrelated people; stop and assess appropriate professional options.
- **Continuity:** A refusal can be the first event. Suspend routine requests and follow the [recovery decision process](stackivo-collectant-end-to-end.md). A dispute, objection or referral can stop direct outreach while authorised internal review, coordination and receipt checks continue. Respect withdrawals immediately. A human service is not an agent feature until operational/legal/partner feasibility is validated.

### Coordinate — agency payment dependency

- **Input:** confirmed creditor and contracted obligor, agency contact and reported funding dependency, outstanding amount and relevant terms.
- **First intervention:** distinguish actual obligation from stated upstream funding. Ask the authorised agency finance contact for the specific missing requirement, responsible approver, and actionable payment date. Record upstream payment as a claim unless verified from authorised evidence.
- **Resolution:** follow agreed plan, independently check creator receipt, escalate through same Recover path if no cooperative response. The brand is not assumed to owe the creator directly; do not contact it without appropriate consent and authority.
- **Separate research:** campaign settlement coordinator for agencies may reduce payout administration, but requires payer-side validation. Not a prerequisite or dependency for the first Collectant launch. No automated payout or fund handling in this MVP.

### Lifecycle shared by all paths

| State / checkpoint | Required result | What happens next |
|---|---|---|
| Intake review | Confirm source, identity, amount/currency/due status; unresolved facts labelled | Save eligible case or hold as incomplete |
| Action needed | Specific blocker and proposed next intervention | Operator completes task or approves exact eligible action |
| Awaiting response | Confirmed actual action/attempt and bounded review date | Wait; reassess on new evidence or review date |
| Commitment pending | Creditor confirms promise amount/date and ledger baseline | Monitor until due date; verify actual payment before next action |
| Verification / dispute | Reported payment, balance mismatch or contested obligation | Suspend relevant outreach, reconcile / human review |
| Paused / escalation review | Explicit pause, objection, repeated failures or no authorised channel | No further automated contact; human decision or safe closure |
| Referral under review | Professional involvement authorised | Track acceptance, owner, scope and next review. Keep direct outreach suspended. |
| Terminal | Settled, cancelled, withdrawn or explicitly closed unresolved | Preserve history/outcome subject to deletion/retention; no ongoing contact |

An active case always has a review date or an explicit reason for waiting indefinitely. Case review acceptance is not execution and does not prove a task is complete. Every executed action has a receipt; current policy and financial state are re-read before any future execution. Existing legacy reminders continue under the original pilot, so any future Collectant ownership activation must explicitly prevent duplicate sends and honor opt-outs across both systems.

## 5. Supporting capabilities and handoffs

| Role | Inputs | Output contract | Authority limit |
|---|---|---|---|
| Collectant | Scoped receivable, approved evidence, actual actions and policy | Evidence-grounded blocker, actionable internal task or communication proposal, review date | Cannot independently collect funds, alter financial truth, set terms, contact unauthorized recipients or guarantee an outcome |
| Reviewer | User-approved agreement/delivery/evidence excerpts | Source-linked relevant clauses, missing/contradictory facts, questions and evidence package | Not legal advice or proof of enforceability; no automatic contact, legal notices or document mutation |
| Verifier | Scoped native ledger or authorised external payment evidence/claims | Match result with amount/currency/reference, confidence and ambiguity; safe manual review | A payer statement or LLM inference is not proof of cash; native balance updated only via existing authorised ledger path; external attestation labelled |
| Human operator / professional | Explicitly authorised case evidence and scope | Completed action, reviewed settlement proposal, or referral disposition with receipt | No authority implied by AI recommendation; user approval for settlement, external sharing and sensitive actions |

Initial product has a single customer-facing Collectant; Reviewer/Verifier can appear as task-specific internal capabilities if helpful. Design their inputs/outputs independent of Collectant UI, so later independent products can reuse them. Do not launch either separately until their independent customer job and demand are validated. Ivo may route to the case workspace or surface a read-only status; it is not a requirement for activating Collectant.

## 6. What is deterministic vs agentic

Deterministic services own eligibility, balances, source reconciliation, access, action limits, blocking conditions, commitments and next-review timing. The initial LLM is only a bounded extractor of unverified claims from approved redacted excerpts, with evidence quotes; the existing model eval and preview gates remain mandatory. It may later propose document classification or appropriate drafts, but cannot mutate the ledger, confirm identity, send a communication or select an unauthorized tool. Model choice remains an evaluated configuration, not the product architecture. Unknown/ambiguous output means human review or abstention.

The first supervised version must be genuinely useful with the model disabled. A human can record evidence, complete an intervention and measure a payment without an API key. After real pilot evidence and model qualification, review whether limited agent orchestration reduces effort further. Do not generate repeated messages as a proxy for outcomes.

## 7. MVP scope and delivery slices

| Slice | Deliverable | Exit criterion |
|---|---|---|
| S0 — validate current pilot | Confirm migrations, authenticated UX, consent protocol and model eval; recruit native pilot cases and replay external examples manually | Real, redacted case histories; baseline/outcome/audit works; no external communication enabled by default |
| S1 — focused acquisition | Product intent persistence, safe auth return state, focused entry shell and activation; preserve existing onboarding | New/existing user can reach Collectant without forced complete OS setup; no commercial access change |
| S2 — source-neutral intake | Native adapter parity, explicit external record/evidence intake, source-scoped dedupe, compatible case identity and migration design | Externally invoiced debt can enter a case without creating a native accounting record; native cases retain history and outcome integrity |
| S3 — resolution workspace | Three path diagnosis, reviewer/verification tasks, real intervention receipt, review date, bounded stop/handoff semantics | Operator can run a full case (including partial payment, dispute and unsuccessful resolution) without using Ivo chat |
| S4 — supervised execution | Verified contact authority, agreed channels, exact approval, scoped audit and duplicate prevention; separate gate from S3 | Correct human-reviewed intervention and actual receipt; no duplicate legacy reminder; pauses/disputes/payment claims respected |
| S5 — expand | Contextual links to native Invoices/Contracts/Proposals; future Reviewer/Verifier and agency discovery | User freely chooses additional product; no duplicate records, entitlements or activation constraints |

S0 and planning/design of S1–S2 can proceed together. The technical plan must establish safe migration/rollback, privilege boundaries, evidence provenance, privacy and metrics before engineering S1–S4. Actual outbound execution, partner-protected payments and recovery services are separately gated; they are not included in acceptance of this document.

## 8. Acceptance scenarios (synthetic, not claims of real outcomes)

| Scenario | Required behavior |
|---|---|
| External invoice, no Stackivo account, no GST profile | Signup resumes the scoped product; external reference enters intake without creating a native invoice or requiring tax setup for collection |
| Existing native invoice | Same authoritative ledger and original ID; no duplicate invoice, case, or counters |
| Duplicate external reference | Reject/review collision in same workspace; no duplicate recovery denominator or chase |
| Missing PO | Produce exact documentation-resolution task; log actual acknowledgement separately from draft |
| Payer promises Friday | Wait until confirmed date, verify actual receipts; missed promise routed to appropriate review, not unbounded chasing |
| Payer claims paid or ledger differs | Pause relevant outreach and ask Verifier; do not mark paid from text or AI |
| Partial payment, TDS or credit note | Reconcile remaining balance and separately classify cash/non-cash; do not inflate recovery |
| Ghosted after delivery | Evidence sufficiency and authorised options reviewed; stop if no viable path/contact permission; no circumvention |
| Agency reports brand payment | Record upstream statement as claim; no automatic brand contact or inference of creditor settlement |
| Payer admits the full amount but refuses payment | Preserve acknowledgement and refusal together. Retire any queued reminder, prepare options and keep the balance open |
| Professional declines the case | Return to internal review with the reason, remaining options and balance intact |
| Payer disputes work or objects to contact | Stop relevant outreach, internal review/handoff only |
| Case revision changes before reviewed action | Re-check/reject stale proposed action; no stale send |
| User withdraws or requests deletion | End case action ownership, respect deletion/retention; no false success; disclose missing measurement |
| Different active workspace or revoked member | No case/evidence/financial access or mutation despite activation; explicit scoped testing |
| Model unavailable or ungrounded candidate | Abstain, preserve manual workflow; no state change |

## 9. Success criteria and research needs

Measure time to first useful reviewed next action, verified/ledger-recorded cash at 14/30/60 days in original currencies, time to first payment, creditor and operator effort, resolved blockers, inaccurate claims/contacts, complaints, withdrawals, and actual added product adoption. Compare with usual practice using the [pilot protocol](stackivo-collections-pilot-protocol.md). Distinguish incomplete or unavailable evidence from zero. Do not attribute all observed cash to Collectant. The earlier prospect counts are overlapping qualitative signals; obtain redacted actual timelines, including failures and payer-side interviews before prioritizing advanced interventions.

Open decisions for next review: (1) approve functional standalone journey, (2) accept a manually confirmed external reference as initial bring-your-own-invoice scope, (3) approve the three paths and supporting capability boundaries, (4) approve work on the source-neutral receivable/case technical specification before code. No changes to existing product navigation, databases, subscription packaging or communication behavior until separately approved.
