# Stackivo system architecture

Architecture review draft, 8 December 2026. The product direction is one interconnected workspace, independent product activation, per-engagement human decisions and two migration journeys. Implementation choices below are proposals until the workflow checks pass. The [Collectant architecture](stackivo-collectant-technical-architecture.md) owns the detailed case migration. The [product audit](stackivo-product-strategy-2-audit.md) records existing dependencies.

**Founder-confirmed priorities.** Agencies, creators and studios first enter through Collectant. Collectant's primary job is to reduce the work of getting paid. Agents curate a chain of actions around each client and case, with human oversight. Negotiator, Contracts, Invoices, Clients, Meetings, Analytics and the rest of the workspace support retention by making the next engagement easier. See the [decision register](stackivo-restructure-decisions.md).

## What the repository supports today

| Area | Observed in the repository | Consequence |
|---|---|---|
| Workspace and roles | `src/features/organizations/server.ts` checks joined and unrevoked membership and role. Existing domain paths also use owner and user-scoped lookups. | Inventory authorization on each reused path, including service jobs, public token endpoints and personal workspaces, before assuming any individual path supports every workspace role. |
| Existing links | Initial schema links projects and documents to clients, often through nullable foreign keys. `convertProposalToContractAction` records the proposal and carries client and project links. | Reuse these relationships. Nullable links do not establish that every UI and action can operate without a CRM client. |
| Accepted terms | `0114_payment_milestones.sql` provides proposal-linked billing schedules and freezes milestone amounts on acceptance. `convertContractToInvoiceAction` requires a client, and derives invoice timing and terms from profile defaults. | Preserve milestone work. Define an explicit, auditable route from accepted terms to the invoice schedule, especially for due-date triggers and later amendments. |
| Receivables | `0117_collection_cases.sql` keys existing cases to native invoices. The M2/M3 design adds independent identity. Ledger entries support multiple payment sources including manual entries. | Rehearse native parity before the source-neutral transition. A ledger entry's evidentiary strength depends on its source. |
| Import | `importClientsAction` caps each call at 200 rows, inserts clients as non-GST and reports counts. Its code does not establish source keys or per-row retry receipts. Bank statement matching is a separate workflow. | Reuse validation and review patterns. Add a staged import with per-row outcomes before treating either feature as workspace migration. |

These findings describe the checked-out code and migration definitions. Live schema, deployment status and cross-role behavior require rehearsal in an isolated workspace.

## Platform and record ownership

Extend the existing Next.js and Supabase application as a modular monolith with one workspace identity and permission model. Reuse current product services. Products can be activated independently and access shared information through scoped service contracts. For example, Negotiator can use confirmed payment history available to its workspace without requiring the user to purchase Collectant or open Clients. Product access, workspace membership, record visibility, and permission to act are evaluated independently.

### Product independence and connected use

Each offered product needs a complete entry-to-outcome workflow when it is the only one enabled. Shared identity, permissions and records can support that workflow behind the scenes. Any required counterpart, agreement excerpt or transaction reference must be enterable or importable from within the product. Capabilities offered as standalone products need their own core-job test before release. Internal support capabilities can remain behind a product workflow.

| Product | Standalone completion test | Connected benefit |
|---|---|---|
| Collectant | Bring an external invoice, review a client-specific plan, act with approval and record a receipt or unresolved outcome. | Use existing agreement, contact and invoice data. Feed verified observations into later decisions. |
| Negotiator | Start with a brief, payer details and user preferences. Produce terms the user can review and use. | Use previous agreements and verified payment behavior, and hand off the chosen terms with their source. |
| Invoices | Create, issue and track payment on an invoice using recipient details entered during the flow. | Pull agreed billing milestones and open the related collection case where applicable. |
| Contracts | Create and send an agreement for signature using terms and parties entered during the flow. Retrieve the signed record. | Reuse chosen terms and hand accepted versions to billing. |
| Clients | Manage counterparties, contacts and notes independently. | Show authorized history from connected engagements, documents and cases. |
| Meetings | Record or bring in an authorized meeting record and capture the decisions relevant to the user. | Attach confirmed commitments to the appropriate engagement or case. |
| Analytics | Use a supported, authorized data import to produce a useful report with coverage visible. | Read connected billing and case outcomes once from their authoritative sources. |
| IVO | Assist with a supported task from user-provided context and available permissions. | Surface authorized records and pending decisions through the same service contracts. |

These are proposed release tests. Current native dependencies and the product capabilities needed for standalone operation require verification. Connected workflows link stable IDs, carry the source and version, and reuse approved data. Disabling an optional product must leave the originating workflow usable, preserve authorized history and prevent actions that have lost permission. Reconnection should recover the same links without creating duplicate documents or cases.

Keep the existing workspace shell, professional product screens and components where they satisfy the workflow. Each product exposes its own primary tasks, navigation and case or document views. Share product entry, role indicators, integration state and activity conventions. A connected handoff opens the relevant existing record and shows what will carry over. An unavailable integration offers the product's normal manual or import entry. Validate these states before visual redesign.

| Record | Authority and use |
|---|---|
| Counterparty and contact | Workspace-scoped identity with distinct roles for contracting party, buyer, agency, approver and finance contact. Allow inline capture and later reviewed linking to Clients. Preserve previous references. |
| Engagement and terms | Link an opportunity, proposal, accepted agreement, delivery evidence and receivables. Contracts owns its signed versions. A proposal or draft is a candidate until authorized acceptance. |
| Invoice and cash | Existing native invoice and payment ledger remain authoritative for native records. External invoices have source references and dated balance observations. Independently supported cash, payer claims and user attestations remain distinguishable. |
| Client history | Source-linked observations with time, engagement, scope and verification status. A read model assembles relevant history for the current negotiation or case. Users can confirm, correct and unlink observations. |
| Decisions and actions | Record evidence used, affected records, permitted actor and approved scope. Distinguish recommendation, approval, executed action and verified outcome. Recheck facts and authority before execution. |

### Decisions and assumptions

| Decision | Proposed default | Evidence that would change it |
|---|---|---|
| Deployment | Extend the modular monolith. Background workers can use the same service contracts. | Measured resource contention, isolation requirements or independent deployment needs justify a separate worker or service. |
| Engagement identity | Reuse a project link where it accurately represents the work. Allow a lightweight engagement reference for a lead or imported case. Decide whether a dedicated record is necessary after lifecycle and cardinality checks. | Many accepted deals per project, pre-project work with durable ownership, or unresolved import mappings require an independent identity. |
| Counterparty identity | Use stable workspace-scoped IDs. A name or shared email is a match hint. Keep multiple scoped roles and an auditable link to Clients. | Sample exports reveal stable identifiers worth recording as source aliases. Ambiguous identities still require review. |
| History | Start with deterministic, typed, source-linked observations and a scoped read model. Build the view on demand for early proof. Materialize only where freshness and load measurements justify it. | Repeated queries or larger imports make the on-demand view too slow. |
| Product activation | Activate independently within the same workspace. Allow explicitly granted shared capabilities with source-level permission. Evaluate execution authority separately. | Access scenarios expose unclear entitlement boundaries or explainability gaps. Fix before launch. |
| Migration | Start with a structured export template and sample-backed mapping. Prioritize clients and open receivables. Include a verified historical sample in the architecture proof. | Prospect exports show stronger demand for a specific connector or materially different identifiers, currency or payment formats. |

### Service and data contracts

These are logical contracts. Confirm the physical schema and existing joins before choosing new tables or migrating records.

| Contract | Minimum data and invariants |
|---|---|
| `EngagementContext` | Workspace, optional party and project links, typed source references, current terms version, authorized observations with evidence grades and dates, missing or conflicting facts. Resolve workspace from authenticated scope. An incomplete context can support questions and internal drafts. |
| `AcceptedTerms` | Immutable version, acceptance source and timestamp, contracting parties, billing milestones with amounts and currency, due-date trigger and related evidence. A later accepted amendment creates a new version. A quote or draft has its own lifecycle. |
| `ReceivableReference` | Stable workspace-local ID, one authoritative native invoice or external source, balance snapshot and revision, source evidence, and links to applicable terms and milestone when known. Promoting an external reference to native authority requires a reconciled link. |
| `Observation` | Subject, typed fact, value, event time, recorded time, source and source version, evidence grade, access scope and current or superseded state. Store corrections alongside provenance. Derive patterns from eligible observations instead of storing model opinions as facts. |
| `ActionProposal` | Workspace, intended action and recipient, exact approved content or financial change, references to relevant terms, case and balance versions, authority, expiry, and idempotency key. Execution revalidates facts, permissions and current policy. |
| `ImportBatch` | Workspace, source account and export fingerprint, mapping version, approver, validation results and row outcomes. Bind reviewed commits to the previewed mapping and data. Distinguish a retried row from a materially changed source record. |

For a draft bill, carry the accepted milestone version and calculate the due date from the agreed trigger once its evidence exists. If a trigger is missing or the invoice conflicts with the accepted agreement, ask the user to reconcile the difference. Preserve already issued invoices and prior terms as historical facts. A later agreement can inform subsequent drafts. Any change to an issued invoice goes through the existing authorized correction process. A paid flag, payment promise, bank transfer reference and cleared allocation have distinct meanings.

### Permission and context checks

Evaluate the active workspace, current role, entity and evidence visibility, product capability and action authority at the service call. Apply the same policy to IVO and direct product entry. Limit history to observations the actor can use for that engagement. A derived signal must not disclose a hidden invoice or private meeting. Restrict model input to purpose-specific excerpts and structured facts. Reviewer can suggest evidence, Verifier can suggest an allocation, and the deterministic service owns amounts, links, state transitions and approval checks. Revocation invalidates pending execution and prevents old cached context from disclosing newly restricted data.

## How agents use the same history

1. At negotiation entry, resolve the counterparty in the active workspace. Show candidate matches for ambiguous identities. Read relevant and authorized signals, such as observed payment timing, prior approved terms, payment-run requirements and disputed acceptance. Display the basis and sample size of any pattern. A new client starts with unknown behavior and targeted questions about terms and process.
2. Negotiator proposes options with cash exposure and tradeoffs. The creator or studio chooses. Contracts records the accepted terms. Reviewer verifies scope and acceptance evidence. Invoices uses the agreed billing milestones. Each product reads the same relevant records and adds its own domain facts through its service.
3. Collectant resolves against the agreed terms and observed balances. It records confirmed blockers and distinguishes cleared payment from a promise. Verified outcomes feed the next negotiation. IVO surfaces decisions under the same permissions. Analytics aggregates linked cash once, with evidence coverage visible.

For example, two verified payments arrived after the buyer's monthly finance run. With a new campaign for that client, Negotiator can propose submitting before the cutoff or asking for an advance, cite the previous invoices, and show remaining exposure. The studio can retain usual terms. If payment later stalls, Collectant already knows the accepted terms and relevant business contact. An imported label or a single late invoice does not establish buyer intent. History is scoped to the workspace, with no shared payer scoring across customers.

## Bulk migration is a platform capability

Provide two entry routes. **Bring your open invoices** supports Collectant without migrating the rest of the business. **Move your workspace** imports linked records in stages. Select the first CSV template and source-specific mapping from prospect export samples. The repository has a client CSV import and bank CSV matching. The client import is limited to non-GST creation, and bank matching has a different purpose from business-data migration. Validate and reuse applicable parsing and review patterns.

| Stage | System behavior |
|---|---|
| Stage and preview | Accept an authorized export. Show mapping, inferred versus missing fields, duplicates, conflicts and totals by currency. Keep raw source provenance and scope access to the import job. |
| Resolve links | Map stable source keys scoped to workspace and source account. Import clients before dependent records. Queue uncertain counterparty matches, duplicate invoices and unexplained amount differences for review. |
| Commit in batches | Support resumable processing and deterministic retry keys. Link existing records explicitly and reconcile approved changes before writing. Stop dependent rows when a parent fails. Persist row-level results and actor provenance. |
| Reconcile and activate | Compare opening balances and counts, resolve exceptions, and give the owner a cutover summary. Activate follow-up separately. Imported rows and historical cash do not trigger reminders, invoice issuance, partner contact or pilot recovery credit. |

Prioritize clients and open receivables, including source references and validated opening balances. Add closed invoices and verified payment history next because Negotiator benefits from actual historical outcomes. Historical contracts, attachments and richer project data follow based on demand and export quality. Preserve external invoice numbers and originals. Start with source references and archive records for imported history. Accounting-grade import and live synchronization require explicit mapping, reconciliation and ownership rules. Undo a batch by reverting untouched import-created records where safe. Route records with later legitimate activity to reviewed correction.

For each staged row, use the workspace, source account, record type and stable external ID as identity when the export supplies one. A file fingerprint and row position can make replay of the same approved export safe. Matching rows across different exports without stable identifiers requires reconciliation. A changed amount or source version needs a reviewed update, never a duplicate or silent overwrite. Capture dependent row failures, previous and imported values, and enough provenance to explain corrections. Keep entry without a full accounting migration available throughout.

At cutover, classify the inventory as external archive, external open receivable or matched native record. Compare source and imported counts, original currencies, invoice totals, opening balances and identified unmatched rows. Break out payments, credits, withholding and unknown amounts. Historical receipts inform history where supported and remain outside post-enrollment recovery. Preview authorizes no notifications. The creditor selects when a reconciled case becomes eligible for supervised follow-up. Keep import-created records identifiable so retries, cancellation and corrections are scoped to that batch.

## How the system runs

Use synchronous authorized reads for current case and engagement context. Use scoped background jobs for large imports, document extraction and derived history updates. The owner service records authoritative writes and their delivery intent atomically where downstream processing is needed. Consumers deduplicate events and preserve per-record revisions. Show data freshness while imports or derived views catch up, and re-read authoritative terms and balances before approved actions. A slow provider or failed model call leaves the case visible and manually operable.

For downstream events, carry a stable event ID, workspace, source record and revision, event type and occurrence time. Resolve sensitive data through authorized reads. Retrying delivery should update a view at most once for a given event. A worker coming back after a gap should catch up from authoritative records. Use idempotency receipts for commands and revision checks for edits and action execution. Expose validation counts, duplicates, changed-source conflicts, processing lag and downstream retries per import or case. Benchmark with representative files before setting throughput and freshness targets.

## Order of work and proof

1. **Map authority and dependencies.** Confirm existing workspace roles, service entry points and actual relationships among Clients, Projects, Contracts, Invoices and collection cases. Specify party and engagement links, invoice source identity, and observed history access. Agree on field authority and conflict handling.
2. **Prove a native workflow.** In a test workspace, carry an approved negotiation term through a contract, invoice and collection case. Reconcile the payment and show the verified outcome on the next negotiation. Test a changed term, an incorrect match, and revoked access.
3. **Prove an imported workflow.** Replay a representative export twice, interrupt a batch and resume, compare amounts, review a duplicate, and activate Collectant on an open imported invoice. Verify zero duplicate records, no historical-cash inflation and no unsolicited side effects.
4. **Prove standalone-to-workspace continuity.** Start with only Collectant and an external invoice. Link the payer after activating Clients, add a related agreement, and view one continuous case and accurate analytics. Use the same example to test least privilege across products and organizations.

### Review criteria and remaining inputs

| Proof | Pass condition |
|---|---|
| Known and unknown client | Negotiator can cite confirmed history before presenting terms, shows uncertainty with sparse data and asks targeted questions for a new client. The user chooses the route. |
| Term continuity | An accepted payment due on the 30th day after confirmed delivery carries into billing and Collectant. A later draft amendment and a seven-day profile default cannot replace it silently. |
| Single cash outcome | A partial receipt represented in an export and matched to a native entry contributes once to reporting. A promise, unverified payment claim or credit does not count as verified cash. |
| Migration recovery | Replaying the same export and resuming a failed batch yield the same record counts and per-currency balances as a single successful run. A reordered export without stable keys routes ambiguous matches to review. |
| Authorization and timing | A cross-workspace ID, hidden project evidence, revoked member, or changed balance after action approval fails the applicable check. A delayed projection is visible and cannot authorize an action. |
| Existing behavior | Native invoice numbering, existing cases and enrollment baselines preserve their behavior through the source-identity rehearsal. Activation of optional products does not duplicate records. |

Before approving physical design, inspect the deployed role and workspace paths in isolation, obtain representative exports with consent, determine how projects map to pre-contract and multi-project engagements, and validate which sources establish accepted terms. Release the shared interfaces only after these workflow proofs. Product design can then specify how each tool presents the same records and decisions.

## Architecture stress test and founder decisions

### Scope of the shared records

I would make a commercial engagement a first-class concept in the interfaces now. It begins when there is a specific opportunity, agreement or receivable to work on, even if the seller never uses Projects. A project can carry execution detail. A counterparty can have multiple simultaneous engagements, and a single engagement can contain multiple payment obligations. Confirm the smallest persistence design with schema fixtures for a negotiation before project creation, one retainer with overlapping invoices, and a Collectant-only case with a payer but no project. An imported invoice can start as a receivable with no engagement link. Link it only when the relationship is established.

Start the client profile with domain facts, the seller's preferences and provenance. Scope defaults to the workspace and counterparty role. A finance contact used on one agency campaign might be a useful suggestion on the next. A channel approval, outreach mandate or accepted term belongs to the specific engagement and action. A relationship summary may travel across engagements within the authorized workspace. A decision to take a deposit or escalate is revisited for the deal in front of the user.

### Effective terms and money

Separate the seller's approved offer, buyer acceptance, the effective agreement, and eligibility to execute a payment-related action. An approved offer can be sent within its authority. Buyer acceptance may be evidenced by a signed document, a proposal acceptance, or externally supplied evidence. The application records the type, actor where known, time, version and provenance. When two sources disagree, retain both and route the effective terms for human review. A user manually marking a contract signed is a different evidence source from a recorded signature event.

This distinction is material in the current repo. `acceptPublicProposalAction` can mark a proposal accepted, then freeze the schedule and attempt to raise and email a deposit invoice in separate calls. `raiseMilestoneInvoice` has a claim, create, link and email sequence. `setContractStatusAction` can stamp `signed_at` through a manual status update. These are observable code paths. They do not establish a universal acceptance policy or transactional end-to-end completion. The rehearsal must reproduce a failure at each boundary and check which steps committed. For new agent-connected paths, replaying acceptance or invoice creation should converge on the same obligation and one intended bill. Track email dispatch separately and reconcile an ambiguous dispatch before retrying it. Preserve existing explicit proposal behavior while proving the new handoff.

For payment decisions, track three separate amounts where the evidence supports them: cleared cash, externally confirmed funds held for an agreed milestone, and the remaining unsecured exposure. An approved deposit, sent deposit invoice, payer promise and confirmed funding are distinct. Never use funding as receipt or assume that an agreement to fund covers the entire balance. Validate the actual funding route before surfacing any amount as secured. A credit, withholding, reversal or contested amount belongs in its own reconciliation category. Set a financial action against the current terms and balance revisions so a later amendment or receipt triggers review.

### Scenarios the architecture must survive

| Scenario | Required behavior | What the fixture should prove |
|---|---|---|
| A studio works with two agencies for the same brand | The contracting agency, end brand and finance recipient are separate roles. Show each agency's relevant payment history. A shared brand name does not combine the obligations or authorize brand contact. | Two invoices with the same visible reference remain distinct when source or obligor differs. A corrected party link preserves original evidence. |
| A trusted payer has one previous invoice still in dispute | Show the verified facts with their age and relationship. Offer usual terms or additional protection based on the seller's preference and current exposure. | A disputed allegation appears as such. The agent does not generalize that dispute into the payer's intentions or trigger outreach. |
| The project has no signed Stackivo contract | A confirmed external agreement or usable evidence can inform the operating terms with source and review status. An unknown due-date trigger stays unknown. | User can use an external invoice without a CRM client. Conflicting due dates or a missing trigger prevent an unsupported overdue assertion. |
| A ₹35,000 job has ₹10,000 cleared and ₹15,000 confirmed held | Show ₹10,000 cleared, ₹15,000 held and ₹10,000 unsecured under the assumed terms. Update the amounts if funding reverses or releases. | Releasing the ₹15,000 transfers it to cash once. The system never counts the same amount as both cash and held funds or as collection uplift before enrollment. |
| An export says paid but has no payment date or receipt | Preserve the imported status as a source claim. Show missing timing and verification in Negotiator. Reconcile before treating the record as closed or using it in a verified payment pattern. | Re-import and later native match produce a single receipt where confirmed. Historical cash stays out of post-enrollment recovery. |
| A client says it has paid after a message was approved | Suspend that proposed contact, ask for reconciliation and require a current action approval if needed. | Show case status and action status independently. Replaying the old approval after a payment claim cannot send. |
| Product access or workspace membership changes | Preserve the business records under workspace ownership. Limit access and future actions to current grants. Rebuild or filter derived context accordingly. | An agent without permission cannot infer private case facts from a summary. A user who returns through a permitted entry point sees the same case identity. |

### Client-specific action plans

Attach a versioned plan to the case. Read client history, the current obligation and evidence, contact roles and the seller's preferences. Show the current objective, the next step, and what would change it. Each step records its reason, evidence, responsible party, channel when relevant, trigger, review date and approval requirement. Steps beyond the immediate next action are conditional. A plan revision preserves completed actions and their receipts, replaces obsolete proposals, and prompts the user only where a new decision or permission is needed.

| Event | What the plan does | Where the user steps in |
|---|---|---|
| Finance flags a missing PO | Assemble the relevant invoice and evidence, locate the authorized finance role, prepare the specific correction request | Confirm the recipient and authorize the outbound request. Approve any invoice correction through its owning workflow. |
| Payer promises Friday | Record the promise with its source, schedule an internal review and check available receipt evidence before further contact | Resolve an ambiguous match or approve a revised intervention if the promise is missed. |
| Payer claims payment, disputes work, or objects to contact | Pause relevant outreach, reassess the latest facts and show the next review task | Decide on the revised route, including any settlement, escalation, new recipient, or external disclosure. |
| Cleared cash is confirmed | Record the linked outcome once, reassess the outstanding balance and close further chase steps for settled amounts | Review discrepancies and partial allocations that the evidence cannot resolve. |

The launch proposal lets agents prepare, monitor and recommend under scoped access. Approval for outbound actions or material decisions is explicit, and plan approval by itself does not grant blanket send authority. User send versus supervised send, standing authorization and the exact outbound scope remain decisions for the execution design. All cases provide pause and resume. A changed balance, dispute, new contact or revoked authority invalidates conflicting pending steps.

### Acquisition, retention and proof

Open directly into case intake from an existing invoice or receivable. First-session value is a useful, evidence-backed next action and a clear account of the work Collectant will take on. Historical import improves context when available. Keep full workspace migration as a separate onboarding route. Show optional products at the point where they solve adjacent work. A missing or disputed agreement can lead to Contracts for future work, a repeated billing exception to Invoices, and a repeat engagement to Negotiator with the payment history already available. Validate retention through actual repeat use and adoption at these moments.

Use cumulative hands-on creditor minutes per enrolled case through a common checkpoint as the primary pilot measure. Include intake, missing-evidence review, approvals, writing, sending and checking receipts. Compare with usual practice for similar payer relationships and case types. Also report case counts, matched cleared cash, time to receipt, unresolved cases, complaints and operator minutes. Fewer minutes caused by abandoning the claim or shifting work to a hidden operator are visible in these accompanying measures. The pilot establishes feasibility and effort savings where observed. Keep any claim of incremental cash tied to the comparison design and sample quality.

The next architecture proof should replay a native case and an imported or external case, each with a real payer response that changes the proposed plan. Include one case where payment is reported but unverified and one where a previously approved step becomes stale. Record what the user had to do and which optional workspace product, if any, would have removed work from the next engagement.
