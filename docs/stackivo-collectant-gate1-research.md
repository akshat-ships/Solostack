# Collectant — Gate 1: resolution mechanism research

7 December 2026 · Research and decision proposal; no implementation, legal authorization or production rollout implied.

## Executive decision

Collectant should combine receivables operations, evidence-based recovery coordination and prospective payment protection. It must accept existing invoices without requiring Stackivo invoicing, CRM, a client portal or payer registration. Its commercial promise is improved payment outcomes and reduced creditor effort, not guaranteed recovery. The existing three-path specification (Collect / Recover / Coordinate) remains valid; this research adds distinct intervention mechanisms and a validation plan. IVO is optional orchestration.

## Evidence and limits

- Founder discovery: approximately 112 self-selected prospects, overlapping reports of late payment (~60), ghosting (~33) and agency dependency (~31). This is qualitative evidence, not population prevalence.
- Akankshaa: invoices already handled; payment can take 30–90 days after publication; one ₹35,000 engagement reportedly unpaid. Final commitments are made by email. Distinguish agreed credit period from overdue payment and a disputed claim from a verified obligation.
- Chrom: written agreement, SOW and advance reportedly present; client unanswered for over six months; studio stopped chasing. Remaining balance and acceptance evidence are not yet known. This is a test of post-delivery recovery, not proof that every contract fails.
- Atradius India 2025 B2B survey identifies liquidity (47%), payment-process delays (36%), invoice disputes and supply-chain disruptions among reasons for delay (multiple responses). This is a broader business sample, not creator-specific. [Survey](https://atradiuscollections.com/dam/jcr%3Ab693e087-ee4d-427e-9075-892bfa10ee04/payment-practices-barometer-asia-2025-india-en.pdf).

## Mechanism selection

| Confirmed blocker | Intervention mechanism | Observable outcome | Dependency / limit |
|---|---|---|---|
| Missing invoice/PO/vendor details | Document exception resolution; request exact requirement; deliver approved correction | Payable accepted for processing | Payer cooperation; accounting review |
| Approval queue | Route to verified business owner/finance contact; establish approval status and payment run | Approval or scheduled run, then receipt | Permission and correct party |
| Valid but long credit terms | Negotiate better future terms; assess eligible financing | Earlier verified net cash | Buyer acceptance or regulated financial partner |
| Delivery or scope dispute | Assemble source-linked obligation and acceptance evidence; negotiate resolution with approval | Documented agreement or qualified referral | No automatic legal merits determination |
| Liquidity constraint | Assess approved instalments or settlement; track commitments and net cash | First and subsequent cleared payments | User consent; no unauthorized concession |
| Unresponsive payer | Confirm obligor, balance, evidence and legitimate authorized channel; assess referral economics | Substantive resolution or documented no-viable-path closure | No bypassing contact objections or public pressure |
| Agency/brand dependency | Establish who actually owes the receivable; distinguish upstream claim from verified funds; coordinate approved responsible party | Creator's cleared receipt | No presumption of direct brand liability |
| Future exposure | Advances, funded milestones, acceptance and release conditions, where mutually agreed | Less unsecured delivered value | Payer adoption; qualified payment partner |
| Reported payment | Match independently verified receipt, partial payments and non-cash adjustments | Accurate balance and no duplicate contact | Authoritative ledger/source evidence |

## Market and institutional mechanisms

| Precedent | What it validates | What it does not validate |
|---|---|---|
| [HighRadius collections](https://www.highradius.com/resources/platform/automated-collections-software/) and [dispute resolution](https://www.highradius.com/software/order-to-cash/collections-management/dispute-resolution/) | Workflows, dispute routing, commitments, evidence and cash application are established commercial operations | Their enterprise economics or outcome claims transfer to small creators |
| [Chaser service pricing](https://www.chaserhq.com/chaser-detailed-pricing-breakdown) | Software plus outsourced human recovery is an established packaging pattern | Its fees, territory coverage or providers are suitable for Stackivo |
| [Upwork funded milestones](https://support.upwork.com/hc/en-us/articles/211063748-How-Fixed-Price-Payment-Protection-works-for-freelancers-on-Upwork) | Funding before delivery changes risk; dispute mechanisms can handle held funds | Retrospective protection for an unfunded invoice or willingness of direct brands to fund milestones |
| [RBI TReDS framework](https://www.rbi.org.in/scripts/bs_viewcontent.aspx?Id=4976), [RXIL FAQ](https://www.rxil.in/faqs/) | Accepted qualifying receivables can be financed through appropriate participants | Financing an unaccepted, disputed or ghosted invoice; zero payer participation |
| [MSME Ministry annual report](https://www.msme.gov.in/static/uploads/2026/05/1bfda06b460e72543530b40817573495.pdf) | Statutory MSE dispute resolution; new cases routed through MSME ODR since October 2025 | Immediate payment or universal eligibility; disposal is not verified recovery |
| [NALSA pre-institution mediation](https://nalsa.gov.in/pre-instituion-mediation/) | Specified commercial disputes may have a mediation path | Applicability to every ₹35,000 invoice or economical litigation |

## Gate 2 legal and partner questions

Counsel must assess MSE status and relevant registration timing, limitation, jurisdiction, signed/unsigned agreements, actual obligor, lawful delegated communications, legal practice boundaries, permissible fee arrangements, record privacy and retention. The [Supreme Court judgment of January 2025](https://api.sci.gov.in/supremecourt/2022/24558/24558_2022_12_1501_58501_Judgement_10-Jan-2025.pdf) discusses registration timing and prospective applicability; do not treat obtaining Udyam today as automatic eligibility for old invoices. The [RBI PA master direction](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896) requires a separate regulatory assessment for any custody/settlement proposition. No in-house escrow, funding, auto notice, legal filing, coercive escalation or guaranteed payment claim in the existing MVP. Partner availability, fees, minimum claim, geography, consent, secure handoff, SLAs, complaints and actual net payout must be verified before a service offer.

## Pilot: first 10–15 consenting real cases

Purposively recruit routine administration, agency dependency and stalled cases; include failures and both native/external invoices. Collect minimal redacted timeline, evidence, amount, currency, payment dates, prior attempts, authorization, current blocker and expected usual-practice effort. Interview five payer-side AP/agency operators to verify blockers and whether optional coordinated settlement reduces their workload. Run supervised/manual interventions only within approved pilot scope. Never represent simulated results as recovery. For an external case use manual records until source-neutral intake is qualified.

Compare baseline versus observed outcomes at 14/30/60 days: verified incremental cash, elapsed time to payment, creditor minutes, operator minutes, blocker closure, complaints, withdrawals, unresolved amounts and net recovery after expenses. Record case selection and censoring, distinguish historical payments from new receipts, and compare a feasible usual-practice cohort; no causal claim from a small uncontrolled pilot.

Illustrative economics only: ₹35,000 outstanding × hypothetical 30% incremental recovery probability = ₹10,500 expected incremental gross recovery before costs. Sensitivity-test probabilities and operator/partner fees using actual pilot data; do not present this as a prediction or price. Compare each proposed intervention with no action or a lower-cost alternative. A small debt can be uneconomic to pursue formally even when valid.

## Decisions and next research

1. Validate the mechanisms through real case review and payer interviews, not only more prospect counts.
2. Commission jurisdiction-specific legal feasibility and partner diligence before exposing recovery services or payment protection.
3. Preserve current source-neutral case work and Reviewer/Verifier boundaries; no new migration or production execution follows from Gate 1.
4. Investigate prospective protection and financing separately from recovery; both depend on additional contracts, payer cooperation and possibly regulated partners.
5. Prepare Gate 2 legal authority matrix and shortlist of partner capabilities, then update intervention acceptance criteria and pilot gates.
