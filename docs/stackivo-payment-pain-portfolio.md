# Stackivo 2.0 — first pain-point portfolio review

**6 December 2026 · Decision proposal, not an implementation mandate.**

## 1. What the founder actually discovered

There are three reported pain clusters: late payments and repeated chasing (approximately 60 people), ghosting after completed delivery (approximately 33), and agency-side payment bottlenecks (approximately 31). These overlap in a self-selected pool of roughly 112 people; they are not market-share estimates. A signed agreement was present in some ghosting cases, so missing contracts cannot explain the entire problem. Missing contracts/protection (approximately seven reported cases) is a secondary prevention hypothesis rather than a fourth acquisition product.

**Diagnosis:** all three clusters describe an outstanding commercial receivable, but the underlying reason and available leverage differ. Building three seller-facing reminder agents would duplicate the same customer job. We should create one independent collection product with differentiated resolution paths, and separately investigate the payer-side agency workflow as a second acquisition opportunity.

## 2. Late payment and repeated chasing — collect earlier, with less owner effort

**Job:** “Get this invoice through the payer's payment process without spending days following up.”

| Root cause to establish | Intervention | Evidence that the intervention worked |
|---|---|---|
| Missing PO/vendor registration/invoice information | Request exact missing requirement from an authorised finance contact and resolve it using available records | Payer acknowledges receipt and confirms invoice accepted for processing |
| Approval bottleneck | Establish approver, current approval stage and next action; do not repeatedly chase a contact who cannot authorise payment | Approval or specific payment run confirmed |
| Payment run scheduled | Record precise date/amount after user confirmation and monitor cleared settlement; avoid unnecessary contact while commitment is current | Verified cash on or before commitment, or one appropriately reviewed follow-up after a miss |
| Payer cash shortage | Offer a negotiated instalment proposal only with creditor approval; distinguish promise from received cash | Accepted plan and actual instalment receipts |
| Deliberate delay | Human review of documented obligations, previous commitments, appropriate escalation and remaining contractual leverage | A useful response, settlement, or clear informed closure |

**MVP:** Collectant takes an existing native or externally issued receivable, asks only for the evidence required to establish the current blocker, and gives a reviewed next intervention. Manual or specifically authorised communications only; no automated threats or unsupported assertions. The user must be able to stop the case. Existing reminders are not enough because they do not identify or close blockers.

**Do not solve by:** adding more reminders, interpreting a payer's promise as an actual payment, or adding a contract template after the fact.

**Measure:** user minutes spent chasing, time to first substantive payer response/confirmed blocker, cash received within 14/30/60 days, and comparable usual-practice outcomes. The preliminary engineering implementation covers case policy and measurement; it does not yet prove recovery.

## 3. Ghosting after delivery — recover where possible; prevent repeat exposure

**Job:** “I delivered the work, the client stopped responding or blocked me, and I don't know what to do next.”

This is materially different from an invoice awaiting finance approval. The creditor's original delivery leverage may have disappeared. The first meaningful output is a recoverability assessment, not another email.

### Post-delivery resolution path

1. Establish the actual obligor (legal contracting party), balance, authenticated documents and whether the work/payment is disputed. Reviewer may assist with identifying relevant agreement clauses, delivery/acceptance evidence and missing facts, but does not certify legal rights.
2. Assemble the minimum authorised evidence: invoice, agreed scope, agreed payment terms, dated delivery/acceptance, relevant communication and verified ledger state. Preserve the source and distinguish user statements from confirmed evidence. No external-data access without consent.
3. Establish whether an authorised payment/finance contact exists. If the original channel is blocked or the payer objects to contact, do not circumvent it or search for unrelated personal contacts. Route to appropriate review; respect opt-outs, contact restrictions and professional boundaries.
4. If a verified commercial resolution path exists, offer a controlled human-reviewed escalation or mutually agreed settlement option. If not, provide an honest assessment of outstanding uncertainties and a consented professional recovery/referral option where appropriate. No claim of governmental or legal authority, public shaming, threats, or guarantee of recovery.
5. Confirm actual receipts through Verifier/ledger. If recovery fails, record the terminal reason and preserve the denominator for pilot reporting. Do not keep contacting indefinitely.

### Prevention path on the next engagement

Offer prospective funded milestones, partial advances, staged acceptance, and controlled final handover only where the payer agrees and the contract permits. A paid milestone or optional protected payment arrangement creates more leverage than a signature alone. Work already delivered/published cannot be made protected retrospectively. Content creators who must publish first may benefit from funding before publication; implementation requires payer adoption, appropriate infrastructure and review. Do not build escrow/custody internally in this phase.

**Portfolio choice:** a `stalled / no-response` path inside Collectant, assisted by Reviewer and a vetted human recovery service. Do not launch a separate ghosting agent yet. Reviewer could become an independent product if prospects show that reviewing agreement/delivery evidence solves a distinct pre-engagement job.

**Measure:** proportion of cases with a usable evidence package and authorised resolution path, verified cash or agreed settlement at fixed windows, time/effort, and adverse contact events. Record cases with no viable path; do not select only successful ones.

## 4. Agency payment bottleneck — a separate two-sided opportunity

**Job for creator:** “The agency says it is waiting for the brand, or says payment has been made to the agency, but I have not received my dues.”

**Possible job for agency:** “I need to coordinate creator documentation, approvals, incoming campaign funds and outgoing payments without continuous follow-up from every creator.” This payer-side job has not yet been validated by our creditor interviews.

### A. Collectant path (does not require agency onboarding)

Identify the creditor/obligor relationship first. Record the agency's statements about upstream payments as claims, not verified facts. Ask the authorised agency finance representative for the actual payment blocker and a realistic payment commitment. Do not assume a brand payment proves an agency obligation, obliges the brand to pay the creator directly, or creates authority to contact a third party. Where the relationship is unclear or disputed, Reviewer prepares evidence for human assessment. Verify any creator receipt independently. If no cooperative path exists, use the same stalled-case review path as ghosting.

### B. Candidate agency-side product: campaign settlement coordinator

If payer interviews show a real administrative bottleneck, build a workflow the agency itself would want to use:

| Workflow | Agency value | Creator value |
|---|---|---|
| Campaign and creator payable register | See amounts, due dates, owners and missing documents in one place | Clear status and requirements for own payment |
| Approval and exception routing | Identify who must clear each payable; resolve incomplete information | Less ambiguity and fewer unnecessary follow-ups |
| Payment-run preparation | Prepare reviewed payout instructions and reconciliation | Clear payment commitment and receipt status |
| Optional partner-facilitated settlement | Reduce manual allocation/reconciliation when agreed | Potentially more predictable disbursement |

Only the relevant creator-facing status should be shared; no disclosure of other creators' amounts, brand commercial terms, bank information or agency finances. Source claims should remain explicitly unverified unless supported by authorised records. No product-controlled funds, automatic payout, split, financing, or guarantee in the initial solution. Actual fund movement would require a separate regulated-partner feasibility and commercial/legal review.

**Hard adoption question:** if an agency deliberately benefits from holding creator money, a status dashboard alone does not fix incentives. Validate whether reduced reconciliation work, predictable campaign closeout and fewer queries create enough payer value. If the agency would not adopt the system or pay more reliably, do not build this product; keep Collectant independent.

**Portfolio choice:** support agency dependency in Collectant now. Research the payer-side settlement coordinator as the strongest potentially separate acquisition path among these three clusters, but do not commit to building it based on creditor-only evidence.

**Measure:** agency willingness to participate, document exception resolution, time to payout, creator queries per campaign, actual cleared disbursements and whether the workflow changes payment timing versus usual practice.

## 5. Portfolio recommendation

| Offering | Customer-facing role | Decision proposal | Reuse from existing Stackivo |
|---|---|---|---|
| Collectant | One independent product, with routine, stalled and agency-dependency case paths | Build/validate first | Cases, outcomes, invoices, payment claims, reminders, evidence preview |
| Reviewer | Evidence and agreement assessment inside Collectant; prospective payment risk review | Supporting capability now; investigate standalone | Contracts, proposals, delivery evidence, document storage |
| Verifier | Reconcile actual receipts and unverified payment claims | Shared supporting capability now; investigate standalone | Bank matching, settlement, payment claims, receipts |
| Campaign settlement coordinator | Agency-side management of creator payables, approvals and payout status | Research before build | Organisations, clients, invoices, payouts/settlement integrations if qualified |
| Human recovery assistance | Cases where creditor needs appropriate independent intervention | Pilot/partner feasibility only | Case evidence and review history |
| Invoices/Contracts/Proposals | Optional preventive and workflow expansion | Preserve existing; independent activation later | Existing products |

Each candidate needs an independent user job and authority boundary. A specialist role can be used internally by several products without adding another customer-facing app, account, data store or billing product. Collectant should not depend on customers buying Reviewer or Verifier. No packaging/pricing decisions at this stage.

## 6. Small next steps and proposed decision gates

### Gate P1 — paid-to-be-paid workflow discovery

- Revisit a small purposive sample of founder-reported cases: at least three across each cluster, including unresolved examples, with permission and redacted evidence. Build a chronological trace from contract/delivery to invoice, communication, commitments and outcome. Avoid fabricated histories and overlap counts.
- Ask the creditor what task they would delegate, what they would not delegate, whether they would bring an external invoice, and what intervention they believe the payer would accept. Do not ask only whether an AI agent sounds useful.
- Interview at least five agency-side finance/campaign operators independently about inbound funding, outstanding creator payables, approvals, documentation, payout runs, and why they would adopt a solution. Ask for a redacted workflow demonstration, not access to sensitive records.
- Use the existing pilot protocol for consenting native cases, retain failures, and use a manually supervised process for external cases until the source-neutral intake is built. No live communications without explicit scope and permission.

### Gate P2 — product specifications (after founder review)

Approve the boundaries: one Collectant product with three case paths; Reviewer/Verifier shared capabilities; separate agency product discovery. Write the independent Collectant entry and case journey spec, evidence/authority matrix, external receivable contract, intervention catalogue and acceptance tests. Define the smallest useful scope of Reviewer and Verifier as part of those paths. Do not build the agency settlement product until payer-side discovery validates its job and adoption incentive.

### Gate P3 — engineering plan (after product specification approval)

Specify additive source-neutral receivable and case identity migration, canonical ledger and external observation boundaries, scoped access, rollback/parity and focused onboarding. Existing collections pilot gates and model evaluation remain active. No customer-facing autonomy until reviewed, permissioned execution and settlement controls are proven. No speculative product rewrite.

**Decision requested:** accept or amend the portfolio recommendation in section 5. If accepted, move to the standalone Collectant product specification and the supporting Reviewer/Verifier boundaries; pursue payer-side discovery concurrently. No additional agent launch is approved by this document.

The [standalone Collectant specification](stackivo-collectant-product-spec.md) is the next review draft, prepared on the founder's request to continue planning. Detailed decisions and engineering authorisation remain pending.
