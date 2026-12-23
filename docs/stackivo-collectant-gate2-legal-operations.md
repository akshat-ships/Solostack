# Collectant — Gate 2: Indian legal and operational feasibility

7 December 2026 · Desk research and product-control proposal. Not a legal opinion, partner qualification, launch clearance or authority to contact a debtor. Scope: domestic B2B commercial service receivables for Indian creators, freelancers and small agencies; exclude consumer lending, cross-border disputes, insolvency proceedings and fund custody from initial operation.

## 1. Operating model

Stackivo provides receivable administration and evidence coordination. A creditor authorizes specific actions; qualified independent professionals handle legal assessment and formal proceedings; appropriately regulated partners handle any financing or payment custody. Funds should flow directly to the creditor through existing authorized methods in the initial pilot. Stackivo does not buy receivables, guarantee recovery or determine enforceability. IVO orchestrates within granted authority only.

| Activity | Initial product behavior | Release boundary |
|---|---|---|
| Intake, invoice reconciliation, chronology | User-confirmed evidence and deterministic arithmetic | Authorized data, scoped access, no assumed balance |
| Diagnose missing PO/approval/document | Candidate internal task or reviewed draft | Confirm source and responsible party |
| Routine commercial communication | Manual, specifically authorized intervention after review | Verified business contact, exact approved content, current case and contact authority, no duplicate reminders |
| Payment promise or instalment discussion | Record claim or draft proposal | Explicit creditor approval; no automatic acceptance or waiver |
| Interest, penalties, statutory eligibility | Candidate review flag only | Counsel verifies legal applicability, dates and rates before external assertion |
| Formal demand, settlement release, legal advice or filing | Prepare neutral factual case pack for referral | Qualified professional and separate authorization; no AI-issued notice or filing |
| Mediation/arbitration | Consent-based referral and progress tracking | Forum jurisdiction, agreement and provider requirements confirmed by professional |
| Funded milestones, escrow or factoring | Research and qualified referral only | Separate regulatory, contractual and partner diligence; no Stackivo custody |

## 2. Legal route triage — not automated advice

**MSE route.** Sections 15–24 of MSMED Act concern qualifying micro and small suppliers. Section 15 limits agreed payment periods to 45 days from acceptance/deemed acceptance; absent an agreed date, statutory appointed-day rules may apply. Section 16 provides statutory compound interest with monthly rests at three times RBI bank rate where applicable. Section 18 provides MSEFC referral. No automatic interest demand or generic 45-day override. Confirm supplier classification, activity, registration history, contract/supply/acceptance dates, actual obligor, objections and balance. The Ministry reports new delayed-payment cases have been filed through MSME ODR since 15 October 2025. Registration timing is legally unsettled: NBCC (India) Ltd v State of West Bengal, 2025 INSC 54, refers questions arising from earlier Silpi/Mahakali decisions to a larger bench. Retrieve current case status and obtain advice before an eligibility decision. Do not automatically exclude or include a prospect based on registration date alone.

**Other commercial disputes.** NALSA describes pre-institution mediation for qualifying commercial disputes at ₹3 lakh or more subject to the statutory urgent-interim-relief exception. Smaller claims such as ₹35,000 do not automatically fall in that route. Counsel should evaluate ordinary civil remedies, consensual mediation, arbitration where a valid agreement exists, economics and jurisdiction. A forum referral is not payment or an award guarantee.

**Time-sensitive cases.** Limitation Act rules depend on claim type and accrual, and acknowledgments/part payments can affect timing subject to conditions. Record original dates and evidence; flag age and uncertainty for urgent professional review, never promise that chasing resets limitation.

**Electronic agreements/evidence.** IT Act section 10A recognizes electronic contracting in principle; it does not establish authority, valid terms or enforceability in every case. BSA section 63 has conditions including certification for qualifying electronic-record evidence. Retain permitted original artifacts, headers, timestamps and provenance; record hashes and chain of custody; professional determines admissibility and certificate requirements. No generated evidence or edited original.

## 3. Mandate and authority controls

Contract Act agency provisions provide a framework for delegated acts, but do not definitively license an autonomous software business or legal practice. Counsel must approve the legal entity's role, terms, representation disclosures, scope and liability. A mandate is scoped by creditor, case, recipient, channel, permitted action, maximum frequency, expiry, approval level and revocation. User cannot authorize actions outside law or third-party channel terms. Never impersonate an advocate, regulator, payer or user; disclose the sender and representative role appropriately. No binding commitments, discounts, new payment terms, release or waivers without explicit case-specific approval and required professional review.

Every eligible communication requires current membership, case balance, evidence version, verified recipient, authority version and exact content. Re-check before execution; expired/stale/revoked requests fail closed. Pause on disputed facts, payment claim, objection, channel block, suspected wrong party or exhausted budget. Never switch channels to evade an objection, contact unrelated personal associates, use shame or threats, make false legal assertions, or retry indefinitely. RBI loan recovery-agent conduct circular is a useful conservative benchmark, not a blanket authorization or necessarily applicable rule for independent trade receivables.

## 4. Professional and commercial boundaries

Advocates Act sections 29/33 and Bar Council rules require counsel review of legal practice, representation, referrals and fee models. Rule 20 prohibits advocates' litigation-contingent fees or sharing proceeds. Thus do not design a legal partner fee as a percentage of recovered litigation proceeds by default. Separately assess Stackivo's own subscription, service fee, recovery fee and referral economics; do not infer that competitor pricing is compliant in India. Obtain written engagement scope, client choice and informed consent, conflict checks, credential checks, clear charges, confidentiality, complaints and disposition reporting. No referral commission/fee sharing until counsel signs off.

## 5. Data governance and evidence

DPDP Act/Rules have phased commencement under the November 2025 notification; core processing obligations are scheduled 18 months from Gazette publication, subject to further legal change. Build toward these now and assess other existing applicable privacy/security rules. Map creditor, payer contact, employee, bank and client correspondence data; determine lawful grounds and roles for each purpose, not just consent from the uploader. Minimize to relevant case excerpts; no mailbox-wide harvesting by default; redact unrelated records; disclose vendors and transfers, prohibit model training on case content absent separate valid authorization, apply scoped access/tenant isolation, encryption, deletion/retention policies and incident procedures. Preserve only necessary originals and access logs; review lawful evidence-preservation exceptions rather than promise unconditional immediate deletion. Vendor contracts and cross-border processing require counsel/security review. No raw evidence sharing with partner before specific consent and purpose review.

## 6. Partner diligence, not partnership claims

| Candidate category | Examples for investigation | Required proof before integration |
|---|---|---|
| Independent commercial advocates | Verified Indian counsel with small B2B matters experience | Bar enrollment, scope, fixed/disclosed fee, jurisdiction, conflicts, turnaround, privacy and complaints |
| ODR providers | JustAct, Presolv360 (investigate trade-service eligibility; their other-sector services do not prove suitability) | Actual claim minimums/fees, neutral appointment, consent, forum validity, language/region, low-value workflow and outcomes |
| Statutory route | Ministry MSME ODR / relevant MSEFC | Eligibility and filing process confirmed by counsel; no private partnership implied |
| Receivable financing | RBI-governed TReDS participants, RXIL/M1xchange | Seller/buyer onboarding, confirmed receivable eligibility, financing cost, no-recourse terms and actual settlement flow |
| Payment infrastructure | Existing approved provider and suitable regulated payment partners | Applicable RBI PA authorization, merchant eligibility, appropriate product contract, direct payout, dispute/chargeback flow and reconciliation |

Evaluate partner economics using verified quotes for ₹5k/₹35k/₹1 lakh/₹5 lakh claims; distinguish creditor's expected net cash, service charges, time and probability. In small claims, conventional litigation may be economically unsuitable. No promises of recovery, success rates or credential verification until diligence is completed.

## 7. Engineering gates and tests

- Existing supervised-intervention fingerprints already bind case/evidence/payment versions; retain them. Add proposed mandate lifecycle and external professional referral record as separately reviewed design, not a migration in this gate.
- Tests: wrong obligor, expired mandate, changed balance, disputed delivery, claimed payment, duplicate legacy reminder, approved content changed, contact objection, attempted unauthorized settlement, unsupported interest, cross-tenant evidence, revoked access, partner disclosure without consent and false cash claim all fail safely.
- Track case receipt, approved action, actual execution, professional handoff and disposition distinctly; an award/settlement/promise is not verified cash. Maintain a complaint and incident pathway; suspend action ownership when required.
- Before pilot expansion: obtain counsel's written scope/terms and data map, verify provider arrangements and cost/consent, test authorization and stop controls, and obtain sign-off on actual outbound execution. No live contact, production migration, fund movement or partner onboarding follows from this document.

## Primary source register

- [MSMED Act 2006](https://www.indiacode.nic.in/bitstream/123456789/19412/1/msme_act_2006.pdf), [Ministry annual report](https://www.msme.gov.in/static/uploads/2026/05/1bfda06b460e72543530b40817573495.pdf), [NBCC judgment](https://api.sci.gov.in/supremecourt/2022/24558/24558_2022_12_1501_58501_Judgement_10-Jan-2025.pdf).
- [Indian Contract Act](https://www.indiacode.nic.in/bitstream/123456789/2187/2/A187209.pdf), [Advocates Act](https://www.indiacode.nic.in/indiacode/handle/123456789/1631?view_type=browse), [BCI rules](https://cdnbbsr.s3waas.gov.in/s3ec0490f1f4972d133619a60c30f3559e/documents/aorexam/18052023_051925.pdf).
- [NALSA pre-institution mediation](https://nalsa.gov.in/pre-instituion-mediation/), [Limitation Act](https://www.indiacode.nic.in/bitstream/123456789/1565/5/A1963-36.pdf), [BSA 2023](https://www.indiacode.nic.in/indiacode/bitstream/123456789/20063/1/aa202347.pdf), [IT Act](https://www.indiacode.nic.in/bitstream/123456789/15983/1/the_information_technology_act%2C_2008.pdf).
- [MeitY commencement notification](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf), [DPDP Rules](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf), [RBI PA direction](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896), [RBI recovery-agent circular](https://www.rbi.org.in/Scripts/FS_Notification.aspx?Id=12378).

Next: Gate 3 — revise standalone Collectant product specification to distinguish software-only, supervised service, professional referral and regulated partner capabilities; define exact intervention contracts and acceptance criteria without prematurely expanding autonomy.
