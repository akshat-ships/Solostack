# Stackivo Collect: outcome-driven collections research and implementation plan

## Product mandate

Keep Stackivo's existing end-to-end client management product. Make collections an outcome-driven core capability that can later be exposed independently. No packaging, pricing, marketplace, or general-purpose feature expansion in this phase. The objective is verified money received, earlier payment, and less owner effort, not reminders sent. This is a design hypothesis, not a claim of proven recovery rates.

## Evidence and implications

* [GAME delayed payments report (India)](https://massentrepreneurship.org/wp-content/uploads/2022/12/Delayed-Payments-Report.pdf): bargaining asymmetry, cash availability, payment-chain dependencies and administrative barriers. A contract and statutory entitlement do not create cash or bargaining power.
* [UK Department for Business and Trade, 2024](https://www.gov.uk/government/publications/late-payments-research-performance-and-practices-across-business/late-payments-research-understanding-variations-in-payment-performance-and-practices-across-business-sectors-and-sizes-html-executive-summary): among 274 respondents with business customers, 40% cited upstream cash-flow problems, 24% administrative errors, and 18% deliberate delay as sector drivers. Multiple responses; not estimates for Indian creators or causal treatment effects.
* [RBI MSME bulletin](https://www.rbi.org.in/Scripts/BS_ViewBulletin.aspx?Id=18879): smaller suppliers may avoid invoking formal remedies because they fear losing business.
* [Three field experiments in non-performing loan collections](https://www.sciencedirect.com/science/article/pii/S2214635022000983): further reminders had small effects; reminders after a promise could be counterproductive. Consumer lending context, so transfer to B2B is unproven.
* [UK Small Business Commissioner casework](https://www.smallbusinesscommissioner.gov.uk/success-stories/consulting-engineering-company/): an independent intervention resolved a previously stalled payment caused by internal communication failures. Case evidence, not a controlled estimate or something Stackivo can replicate with governmental authority.
* [Chaser Care](https://www.chaserhq.com/features/chaser-care-service) and [Upflow AI](https://upflow.io/ai-collections-software): specialist-led collections and reply-aware promise/dispute tracking already exist. AI follow-ups alone are not defensible differentiation.
* [Contra funded projects](https://help.contra.com/en/articles/9322763-paid-projects): pre-funded milestones shift risk before delivery, but require payer adoption.
* [RBI TReDS FAQ](https://www.rbi.org.in/commonman/english/scripts/FAQs.aspx?Id=3138) and [2026 directions](https://www.rbi.org.in/scripts/notificationuser.aspx/upload/notification/pdfs/NotificationUser.aspx?Id=13526): qualifying receivables may be financed through authorised operators; eligibility, acceptance and underwriting apply. Investigate partners, not proprietary lending.
* [MSME ODR guidelines](https://odr.msme.gov.in/assets/pdf/MSE_Scheme_on_ODR_for_Delayed_Payment_Guidelines.pdf): eligible micro and small suppliers have a negotiation/dispute path. No guarantee of settlement or payment. Obtain jurisdiction and professional review before referral.

## Current product baseline

* `src/features/collections/server.ts`: org-scoped invoice balances, payment history, pending claims and bank matching.
* `src/features/invoices/reminders/engine.ts`: scheduled offsets, pause and payment-claim blockers, one-tap WhatsApp.
* `src/features/invoices/reminders/run.ts`: daily scheduler and idempotent email delivery; replies currently go to seller email, not a case-specific agent inbox.
* `src/features/invoices/settlement.ts`: authoritative settlement calculation; do not duplicate financial truth.
* `src/features/proposals/schedule/`: milestone/deposit schedule support.
* `src/features/email/`: delivery and sender identities, including Gmail send-as. Sending consent is not permission to read inboxes. [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) and [push](https://developers.google.com/workspace/gmail/api/guides/push) require separate consideration.
* Existing Ivo tools, client portals, documents, invoice claims, and accounting access are integration surfaces, not new independent systems.

## The unit of work: a collection case

A case is a persistent, permission-scoped process for one payer, with one or more linked invoices, separately tracked balances and evidence. It has an explicit blocker, accountable contact, next action, next review date, communication history, and outcome. One primary collection owner per invoice avoids conflicting reminders. Accept legacy invoices through explicit import/verification later, without forcing a whole CRM migration.

| Blocker | Meaningful intervention | Resolution proof |
|---|---|---|
| Invoice not received / rejected | Confirm correct AP destination; provide required document through approved channel | Payer acknowledges valid receipt |
| Approval pending | Identify approver and exact outstanding requirement | Approval or documented next step |
| Promise to pay | Capture amount/date/authority; suspend routine chasers until applicable review | Bank/provider settlement or missed promise |
| Cash shortfall | Propose feasible instalments, subject to creditor and payer agreement | Verified instalments and remaining balance |
| Genuine scope dispute | Pause contested collection; isolate undisputed portion where confirmed; assemble acceptance evidence | Agreed resolution or professional referral |
| Agency awaiting brand | Record claimed dependency, distinguish obligation from funding source; ask authorised agency contact for status and plan | Confirmed payable status or payment |
| Ghosting / repeated failed commitments | Stop repetitive messages; approved contact escalation, human case review and referral when appropriate | Response, approved resolution, or terminal unrecoverable status |
| Claimed payment | Pause pending claim verification; reconcile reference/amount | Verified payment ledger record |

Never treat silence, an email read, a promise, a reported UTR or an LLM inference as settlement. Distinguish cleared cash, tax withholding, credit, and write-off. Do not add balances across currencies without an explicit conversion policy.

## System design

1. Case event store: invoice issued/due, contact authorised, inbound message captured, blocker classified, commitment proposed/confirmed/broken, dispute raised, claim reported, settlement verified, escalation approved, case closed. Keep append-only evidence references and actor/time provenance; correct errors through new events.
2. Deterministic policy/state machine: decides permissible actions and review timing from verified case and invoice state. Every case has a next review or documented terminal reason.
3. LLM adapter: extracts structured evidence from user-provided or authorised inbound messages; drafts neutral replies; proposes next actions. Strict schema, confidence, quoted evidence and abstention. Untrusted payer text cannot grant permissions or execute instructions. Financial calculations, dates from source evidence, access control and tool execution stay deterministic.
4. Action queue: approval-gated drafts first, explicit opt-in for limited routine automation later. Just before sending, reload balance, case revision, pause, dispute and payment-claim status. Deduplicate with durable action identifiers. Suppress competing legacy reminders for enrolled invoices only.
5. Communication: initial case-specific reply destination or manual reply submission, authenticated webhook and verified case routing; outbound uses existing delivery layer. Preserve sender identity and tenant boundaries. No broad inbox grant needed for first pilot. WhatsApp stays manual until compliant two-way integration is established.
6. Settlement: existing invoice/ledger and verified bank or payment provider events remain source of truth. Resolve only when no collectible amount remains; distinguish cash recovery from cancellation or write-off.
7. Human recovery: case handover includes evidence, authorised contacts, amount, previous actions and current dispute status. Partner availability, data sharing consent and appropriate professional requirements are launch gates. No invented legal notices, threats, public shaming, harassment, or unrelated contacts. The system cannot force a transfer.

## Payer experience

Provide a low-friction case-linked payment response page: pay, report a payment, confirm planned date, identify missing paperwork, raise a dispute or request a payment plan. No mandatory account creation for appropriately scoped access. A reply in ordinary email should also work. This is how the payer resolves a real blocker instead of receiving more reminders. Validate willingness to use this with agency finance staff.

## Pilot before production autonomy

Recruit consenting freelancers from the interview cohort and obtain anonymised case histories, including invoices, payments and dates, contact roles, replies, and counterparty objections. Do not assume the 112 self-selected prospects represent all freelancers; complaint categories overlap. Use 15–30 cases spanning recent overdue, repeated missed commitments, agency dependency, ghosting and disputed balances. Interview at least five payer-side finance or campaign operations staff. No outreach to actual debtors without explicit case-level authorisation.

Run a supervised concierge pilot against the existing reminder-only process where practical (matched by age, amount, blocker, payer history; staggered rollout or random assignment where feasible). Record the original collectible cash at enrolment, every action, human minutes and verified cash after 14/30/60 days. Include all enrolled cases, including failures, and report by age and blocker. Measure recovery uplift rather than attributing every payment to Stackivo. Record complaints, incorrect sends, dispute handling, relationship damage and data exposure as countermetrics.

## Engineering gates

* Gate 0 — collect real anonymised case timelines and payer interviews; identify which policy transitions change outcomes. Test historical scenarios offline with no external sends.
* Gate 1 — implement pure event reducer and deterministic policy, typed blocker/commitment/dispute states and scenario tests. No UI expansion, new model vendor, or autonomous sending required.
* Gate 2 — integrate case persistence and org access control; ensure one collection owner, ledger reconciliation, auditability, idempotent actions and safe pause/stop behavior. Manual evidence intake, approval queue, shadow decisions.
* Gate 3 — consented pilot with human-approved communications and case handoffs; measure cash and owner effort. Only after safety and outcome review allow limited routine actions to execute automatically.
* Gate 4 — reply ingestion and constrained LLM extraction; benchmark current Ivo provider against candidate models (including DeepSeek/Groq/NVIDIA-hosted models) on a labelled, consented test set. Measure blocker/date/amount extraction, abstention, invalid actions, latency and cost; no model migration until evaluation justifies it. Never send unnecessary confidential records to a provider.
* Gate 5 — explore funded milestones, authorised recurring payment mandates, agency settlement and financing through appropriate partners as separate experiments. Do not promise guarantees or build custody into Stackivo. These methods are optional, not prerequisites to recovering existing invoices.

## Acceptance scenarios

* A promised Friday payment pauses ordinary chasing; when Friday passes without verified payment, one appropriate follow-up becomes eligible.
* A missing PO results in document resolution rather than another generic demand.
* A client with a pending payment claim receives no automatic demand until verified or resolved.
* Partial payments reduce the current cash balance; withholding and credit are not recorded as collected cash.
* Two invoices for the same agency can be coordinated without duplicates, but each remains independently reconcilable.
* A disputed invoice pauses the disputed collection path immediately; no automated legal assertion.
* A silent payer after repeated attempts triggers review, not an infinite messaging loop.
* A stale queued action cannot send after settlement, pause or dispute.
* A malicious or mistaken inbound message cannot override permissions, change bank details, invent a promise or access another workspace.
* A seller can stop a case immediately and export its history. No external handover without approval.

## Gate 0: interview-to-intervention mapping (provisional)

The following are anonymised archetypes drawn from the founder's interview summary, not verified transaction histories. No recovery result can be inferred from the descriptions.

| Reported situation | Counterfactual intervention to test | Critical unknown |
|---|---|---|
| 162 emails over 16 months | Stop repetitive chasing much earlier; independent case review and authorised finance escalation | Whether an alternate contact or viable recovery path exists |
| Signed SOW and advance, final identity work delivered, six months of silence | Managed recovery of remaining balance; optional payment-linked handover for the next project | Whether the balance is disputed, whether deliverable control is contractually available |
| Brand uses delivered content and stops communicating | Preserve acceptance/publication evidence for a human-reviewed recovery referral | Which legal entity owes the creator and whether the claim is documented |
| Agency says brand paid but creator remains unpaid | Ask the agency's authorised finance contact for a payment commitment; verify claimed upstream receipt only through authorised evidence | Whether the agency actually received funds and who owes the creator |
| Repeated payment delays across multiple agencies | Track each payer separately, limit further exposure, manage promises and pursue supervised recovery in parallel | Existing payment terms, cash constraints, and agency willingness to cooperate |

For real replay, request 15–30 redacted case timelines containing the due date, invoice amount/currency, cleared payment amounts and dates, contact roles, dates and substance of prior replies, dispute status, and final outcome if known. Preserve source distinctions: payer claims are not verified payments. The founder's aggregate counts cannot substitute for these timelines. Interview both payer and creditor with consent.

## Implementation checkpoint

The first offline, single-invoice policy kernel now lives in `src/features/collections/case-policy.ts`, with synthetic scenario coverage in `case-policy.test.ts`. It proposes approval-required interventions and stops for unverified contacts, disputes, claims, pauses, changed ledger balances and bounded contact attempts. It has no production integration or external execution. Pilot cooldown and attempt limits are initial hypotheses, not validated effectiveness parameters. The case reducer is not an authorisation boundary; persistence, provenance validation, tenant scope, contact-level policy and transactional pre-send checks remain Gate 2 work. Real-case validation remains open at Gate 0; multi-invoice coordination, verified instalment handling, reset/review semantics and historical contact import must be specified before enabling live cases.

### Gate 2A: persistence and shadow invoice integration

Migration `0117_collection_cases.sql` adds single-invoice case storage, append-only evidence events, revision-checked transactional append and active-workspace operator access. The database derives actor, organisation, event date and commitment cash baseline rather than trusting caller input. The first release caps a case at 1,000 events; history replay fails closed if incomplete. `case-replay.ts` validates stored history; `case-server.ts` reads the existing settlement, pending claims and pause preferences and returns a shadow decision only. It does not send anything, change reminder ownership or mutate the ledger. No live database migration has been applied by this work.

Before Gate 2B (operator intake and approval queue), apply 0117 to an isolated test database and verify atomic rollback, two concurrent writes at the same revision, duplicate event rejection, cross-workspace denial, revoked/readonly role denial, malformed event rejection, anonymous denial and preservation of ledger balances. The TypeScript replay tests are not a substitute for those database checks. No PostgreSQL/Supabase CLI was available in the implementation environment.

### Gate 2B-1: local supervised review workflow (shadow only)

`evidence-intake.ts` validates explicit operator attestations against a strict event-specific schema. Actor, active organisation, event date and ledger baseline remain database-derived. `case-server.ts` now offers internal, session-scoped evidence recording via the 0117 append RPC and a bounded review queue read. No UI, public endpoints, jobs or outbound tools call these methods yet.

`review-queue.ts` projects one recommendation per invoice, prioritises internal review over proposed communication and fingerprints the recommendation's case revision, invoice observation, currency, payer identity and review day. Receipts become stale when any of those inputs change. Accepted receipts record manual review intent only; they do not authorise delivery. Receipts are not yet persisted. A fresh read is a best-effort preview, not a transactional execution check. Contact identity verification is still a manual attestation and must be strengthened before any execution capability.

Next: validate 0117 in a disposable database, implement durable operator review receipts (with actor attribution and revision checks), and expose a confined supervised pilot interface. Keep legacy reminders unchanged until explicit collection ownership and atomic pre-send checks exist. No outbound sends can be enabled by this checkpoint.

### Gate 2B-2: durable review receipts

The founder confirmed the 0117 database implementation. `0118_collection_review_receipts.sql` adds immutable operator review attestations. Only the trusted server adapter can invoke the service-role write RPC; it verifies the user session, regenerates the recommendation, and derives all authority fields. The RPC checks membership, invoice/workspace identity, case revision and review day under locks. An identical retry returns the existing receipt; a conflicting disposition is rejected. Authenticated operators can read only receipts from their active workspace, not mutate them directly.

The queue now loads persisted receipts and suppresses only the exact matching invoice/revision/fingerprint. Changed payment evidence, contact, day or case state regenerates the recommendation. The history reader retains older attestations for review. These receipts are **manual review intent**, not verified work completion, payment, or permission to contact a payer. The snapshot read is not fully atomic with all financial/preference reads, so a gap can create a stale receipt; the next queue read discards it. A future action executor must use separate transactional authorisation and must never treat these receipts as send credentials.

New migration 0118 must still be applied and validated on a disposable database: independent active-workspace reads, revoked and read-only roles, denied direct authenticated RPC/table writes, revision/day mismatch, concurrent duplicate/conflicting decisions, and no invoice or ledger changes. TypeScript and 154 unit tests passed; no live migration or sends were performed. Next: supervised pilot interface with evidence entry, case history, manual review and clear pending work, followed by real-case replay and outcome measurement.

### Gate 2C: allowlisted supervised pilot interface

The Collections page links to `/dashboard/collections/pilot` only when the active workspace is explicitly allowlisted in the server-only environment variable `STACKIVO_COLLECTIONS_PILOT_ORG_IDS` (comma-separated organization UUIDs). Blank or absent means disabled. Both pilot routes and all three server actions independently check the active workspace and operator role. The pilot uses explicit org-scoped invoice and case queries; existing collection and reminder pages do not query new tables merely because the code is deployed. This is a UI rollout gate, not an additional entitlement restriction on the existing 0117 operator RPC.

After migrations 0117 and 0118 are verified in the test environment, add only a consenting test workspace ID to the allowlist. Navigate to Collections → Open pilot. Choose an eligible overdue invoice, explicitly enrol it, record a factual blocker/contact/promise, inspect the proposed intervention, accept or decline for manual review, and confirm that the receipt survives refresh. Change the case evidence or record a payment through the normal invoice workflow and verify that the recommendation becomes stale or closes. Review history remains accessible through the recent cases or invoice-specific pilot route. Verify the non-allowlisted workspace and read-only roles cannot access the pilot or mutate it through server actions. Test the page on mobile and in both workspace themes before opening it to users.

Neither enrolment nor any other pilot control sends a message, pauses the legacy reminder engine, records payment, or authorises automated recovery. Operators may record a contact attempt only after it has independently happened. The first pilot is bounded (20-case queue pages and recent history, 100 oldest overdue invoices scanned); no public launch or adopter outcomes are claimed. The next engineering step is a controlled outcome measurement layer and real-case pilot validation, then communication drafting/approval only after independently verified contact and execution controls.

### Gate 3A: prospective cash outcome measurement

Migration `0119_collection_pilot_baselines.sql` introduces an immutable enrolment snapshot and an atomic enrolment RPC. It derives workspace, actor, enrolment time, invoice amounts and existing ledger payment IDs at enrolment, checks overdue eligibility and cash/TDS reconciliation, and records the first case event in the same transaction. Existing cases have no retrospective baseline; do not fabricate one. The server action now uses this RPC for new pilot cases.

`pilot-outcomes.ts` calculates initial collectible cash with the existing settlement formula, then measures ledger-recorded cash received after enrolment, with 14/30/60-day maturity windows. A row must be new, recorded after enrolment, dated as paid after enrolment, and in the invoice currency. Previous or backdated payments, TDS-only entries, credits, cancellations, and potentially refundable overpayments cannot inflate the cash outcome. Inconsistent or incomplete ledger histories are unavailable, not zero recoveries. Reported cash is observational, not causal uplift; manual ledger entries are attestations, not independent bank verification. Subsequent corrections can change historical readings. Pilot views no longer use the legacy paid-status shortcut to infer cash. The case detail includes an outcome card with explicit immature and unavailable states.

Validate 0119 on a disposable database: role/workspace denial, concurrent enrolment and payment, stale summary rejection, rollback of both case and baseline on failure, legacy case no-baseline behavior, and no change to invoice/payment rows. No live migration was performed. Unit tests (162) and TypeScript passed. Next: cohort reporting with the full prospective enrolment denominator, including unavailable and cancelled cases; preserve cohort membership across deletion or withdrawal before estimating recovery rates. Measure operator effort and complaints, recruit consenting pilot cases, and compare against baseline/reminder-only cases. No attribution or public effectiveness claim is supported yet.

### Gate 3B: retained cohort reporting and pilot protocol

Migration `0120_collection_pilot_cohort.sql` captures a minimal prospective enrolment denominator from each frozen baseline, atomically on insertion, and copies still-existing prospective baselines. It retains only a workspace-scoped random membership ID, nullable baseline link, enrolment date, currency and original collectible cash; removing a case clears its link and its outcome becomes unavailable. Workspace deletion cascades the cohort data, and any required privacy erasure must take priority over reporting. Earlier deleted cases cannot be reconstructed. A subsequent explicit enrolment is a separate episode, not recovery of the removed history. No cross-workspace data or payer identity reuse.

`pilot-cohort.ts` computes currency-separated mature-window denominators, measured case counts, observed cash and unavailable denominators. No percentage is displayed unless every mature case in that currency has an available outcome. Zero is displayed only for a measured zero. The cohort page (`/dashboard/collections/pilot/outcomes`) is allowlisted and reads the complete retained cohort, not recent cases; if the 200-enrolment pilot reporting capacity is exceeded no partial rate is shown. Incomplete batch ledger reads become unavailable outcomes. Results remain observational and can change after ledger corrections.

Before enabling the report, validate 0120 on an isolated database: baseline insert creates exactly one member, failed enrolment rolls back both, repeated migration backfill is idempotent for linked baselines, case deletion detaches rather than deletes membership, workspace deletion removes it, direct writes and unauthorised workspace reads are denied, and SQL denominator equals TypeScript settlement for TDS/credit/rounding scenarios. `stackivo-collections-pilot-protocol.md` specifies consent, recruitment, comparison groups, maturity checkpoints, human effort/safety measures and withdrawal rules. Actual trial-arm assignment and effort instrumentation are not yet built; the protocol is not pilot execution. Next: run anonymised case replay and onboard consenting pilot participants, then build the constrained AI evidence extraction benchmark.

### Gate 4A: read-only AI evidence benchmark

`evidence-extraction.ts` defines a provider-independent, bounded read-only conversation parser. Its output can contain only unverified reported blockers, promise candidates, payment claims, disputes, contact objections or abstention. Each candidate must reference the latest payer message and contain an exact contiguous quote; raw dates and amounts must appear verbatim in that quote. No normalized amounts/dates, ownership/identity claims, actions, case-event writes or payment verification are available. A reply may still be semantically misclassified despite a valid quote; human confirmation is required. The latest-message rule is intentionally conservative until conversation lifecycle and contradiction handling are validated.

`evidence-fixtures.ts` contains 21 fictional examples, not actual prospect transcripts. `evidence-benchmark.ts` scores per-label precision/recall, literal-field exact recall, case classification/field match, invalid outputs and provider failures. The unit tests use an oracle solely to test the harness and a fake provider to test failures; 100% oracle accuracy is not model performance. `evidence-model.eval.ts` is an explicit synthetic-only evaluation through the existing Groq adapter. Default `npm run eval:collections` skips the remote run. To run against a configured model, set the existing Groq credential securely in the local environment, optionally set `GROQ_MODEL` to the candidate model, and run `SUPABASE_SERVICE_ROLE_KEY=synthetic-eval-placeholder STACKIVO_COLLECTIONS_SYNTHETIC_MODEL_EVAL=1 npm run eval:collections`. The placeholder is only required by shared env validation; the benchmark never calls a database. Record the actual reported model (fallback may occur), token usage and duration. Compare models on the same fixed synthetic set; zero false positives on abstention fixtures and zero invalid/unavailable outputs are minimum gates, alongside provisional 95% label precision and 85% field/case exact recall. No live provider evaluation has been run by this work.

Before exposing to pilot users, assess on a separate labelled, redacted and consented transcript set; confirm provider data handling and permissions, review errors with a human, and build a preview-only workflow with explicit operator confirmation. No real conversation ingestion, external LLM transmission, autonomous actions or outbound communication is enabled. No database migration required for 4A. Gate 3 pilot recruitment and actual recovery validation remain outstanding and cannot be inferred from this benchmark.

### Gate 4B: gated evidence preview integration

The pilot case page contains a disabled-by-default AI preview for a manually pasted, redacted latest payer reply. The operator must explicitly confirm redaction and permission to send the excerpt to Groq on each request. The preview rejects obvious emails/UPI handles, URLs, long numeric identifiers and credential/reference labels; these checks are not a guarantee of anonymity. Do not submit names, private identifiers, confidential terms or unrelated information. Only the excerpt and a constant synthetic message ID are sent to the provider; no case, workspace, invoice or user identifier, balance, history, or tools. Stackivo does not write the excerpt or extraction to its case/ledger storage. Provider handling and infrastructure logging/retention must be reviewed before real data is used.

Both the pilot and preview workspace allowlists must include the active workspace, the session must be an operator, the model must be explicitly configured and exactly match `STACKIVO_COLLECTIONS_AI_APPROVED_MODEL`, and the Groq and Upstash credentials must be configured. The dedicated limiter fails closed if unavailable; limits are 12 previews per operator per hour and 60 per workspace per hour. The approved model path and the synthetic benchmark disable Groq's normal automatic model fallback. The server checks the scoped case/revision before calling the extractor, then re-reads case evidence and financial state and discards a stale result. There is no write/send capability, no automatic conversion into CaseEvents, and no approval credential. The user must independently confirm any evidence and input it using the existing manual form; payment claims go through the normal invoice verification workflow.

Local configuration did not contain a Groq credential; the live synthetic benchmark remains unrun. The preview must remain disabled until actual synthetic and separate consented/redacted held-out transcript evaluation and provider privacy review are complete. Only then explicitly configure `STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS`, `STACKIVO_COLLECTIONS_AI_APPROVED_MODEL` and `GROQ_MODEL` in an approved test deployment; all flags default off. Configuration is a manual release gate, not a proof of completed model evaluation. No new migration, actual customer data transfer, or outbound messages occurred. Next: execute the configured synthetic benchmark, review actual errors and qualify a model before enabling this preview. Test the enabled UI and real consented pilot separately.

## Defensibility hypothesis

The moat is a reliable collection execution loop, integrated evidence and verified outcome feedback, not the underlying LLM. Over time, favour privacy-preserving aggregate intervention performance and each user's own payer history. No shared client blacklist or cross-tenant personal data reuse. Prove incremental recovery and lower chasing effort before expanding into standalone products.
