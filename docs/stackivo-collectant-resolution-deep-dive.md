# Collectant research on payment resolution

8 December 2026. Research addendum to the [product specification and pilot runbook](stackivo-collectant-gate3-pilot-spec.md).

## Product decision

Start with Indian creative studios and small agencies that invoice recurring business customers. Qualify the first use case around delivered work, a known contracting party, and a reachable business contact who can confirm what remains before payment. Include freelancers and solo creators in discovery and retain a separately reported stalled-claims track. The choice of initial segment reflects the ability to observe multiple invoices and payment stages. Verify it in the pilot.

Build around the transition from **invoice sent** to **invoice acknowledged, accepted for processing, and paid**. Treat each as a distinct event. Collectant earns its place if it can obtain a useful payer response, close a specific blocker, and reduce time to verified cash or creditor effort at an affordable service cost.

## Evidence and competitive implications

| Finding | Product implication | Evidence limit |
|---|---|---|
| Atradius India’s 2026 survey identified quality disputes, banking delays, internal approvals and complex payment processes among reported causes of late payment. [Survey](https://atradius.de/dam/jcr%3Adf5b194f-25fd-4138-817d-bd558aa8dea5/payment-practices-barometer-india-2026-en.pdf) | Diagnose finance, delivery and payment exceptions separately. A sales contact may have no way to resolve them. | Multi-response survey of businesses. The mix among Stackivo prospects is unknown. |
| SAP distinguishes invoice routing, reconciliation and payment status. In one documented closed-PO scenario the buyer must reopen or replace the PO. [Status flow](https://help.sap.com/docs/buying-invoicing/creating-and-managing-invoices/invoice-and-invoice-reconciliation-status-flow), [closed-PO example](https://support.ariba.com/item/view/KB1497089?HelpCenter=1&persona=seller) | Create a specific task for the person who can remove the obstacle. Capture confirmation from finance or the payer’s system. | Documents actual processes and exceptions. Their frequency and timing for small suppliers are unknown. |
| Zoho Invoice offers scheduled reminders. Chaser combines software with a dedicated receivables specialist. Kolleno offers disputes and cash application alongside collections. [Zoho](https://www.zoho.com/in/invoice/help/settings/reminders.html), [Chaser](https://www.chaserhq.com/features/chaser-care-service), [Kolleno](https://www.kolleno.com/) | The pilot must show the cost and incremental value of handling a real blocker using documents the creditor already has. | Vendor descriptions establish features. They do not establish comparative effectiveness for this segment. |
| Contra offers guest checkout and several billing arrangements. Upwork fixed-price protection depends on prior funding. [Contra](https://help.contra.com/en/articles/13754797-how-can-independents-get-paid-on-contra), [Upwork](https://support.upwork.com/hc/en-us/articles/211063748-How-Fixed-Price-Payment-Protection-works-for-freelancers-on-Upwork) | Account-free payment is an adoption requirement. Explore funding a milestone on new projects as a separate product experiment. | Marketplace buyer cooperation and funding behavior may differ from established Indian brand procurement. |
| Billbooks' invoice analysis identifies why reminder comparisons are biased when sellers selectively enable reminders on their hardest invoices. [Analysis](https://www.billbooks.com/payment-advice-study/) | Assign comparable payer relationships before the intervention. Record baseline differences and ordinary contact in both groups. | Observational vendor dataset. It supplies no causal estimate for Stackivo. |

## What Collectant actually changes

| Situation | Evidence to obtain | Intervention | Outcome to record |
|---|---|---|---|
| Payer says it never received the invoice | Relevant finance address, payer's submission requirements and invoice reference | Creditor sends the invoice and missing documents through the accepted channel | Finance acknowledges the specific invoice. Acceptance for processing is recorded separately. |
| Invoice was rejected | Exact exception, responsible party and version previously submitted | Request the specific buyer-side change or submit a creditor-approved correction | Payer confirms the corrected submission passed the reported check. |
| Approved invoice awaits payment | Who approved, approval date, expected payment run and amount | Confirm the next run and review after the commitment date | Committed date and later bank or provider evidence of cleared cash. |
| Agency says the brand has yet to pay | Signed terms, creditor's contracting party, and source of the upstream claim | Ask the authorized agency finance contact to confirm the dependency, owner and next review date | Confirmed dependency or a usable clarification. Upstream cash and creator cash remain separate. |
| Payer disputes delivery or stops responding | Agreed scope, delivery and acceptance evidence, balance, authorized contacts and prior attempts | Suspend routine chasing on disputed amounts. Review the evidence and evaluate an agreed resolution or qualified referral | Document decision, professional acceptance where applicable, cost and independently verified resulting cash. |

Represent the payable as a sequence of observed checkpoints. Each case stores the last confirmed stage, the source, the confirmed blocker or an explicit unknown, the responsible person, an approved next action and a review date. Reassess changes against current case evidence and balance. A payer reply can use the existing email thread. Sensitive documents use the payer's existing approved channel. No portal account is required.

For Akankshaa's reported ₹35,000 case, confirm the current balance, contracting party, delivery acceptance and latest response before assessing a paid intervention. For Chrom's case, the signed scope and advance strengthen the available evidence, while the remaining balance, acceptance, and any cooperative route still need confirmation. A proactive alternative for future projects is a funded first milestone or advance that the payer agrees to before publication or handover. Test uptake and any lost deals before selecting a funding partner. [Upwork protection conditions](https://support.upwork.com/hc/en-us/articles/211063748-How-Fixed-Price-Payment-Protection-works-for-freelancers-on-Upwork)

## Economics of old and small claims

Sama's published schedule for claims below ₹1 lakh lists ₹2,500 registration, ₹1,000 at consent and ₹1,500 at settlement, with GST and stamping extra. Confirm the applicant's eligibility, whether these stages are cumulative and who pays them. Treat ₹5,000 as an illustrative full schedule if additive. Confirm spend already incurred if the other party declines. [Sama fee schedule](https://www.sama.live/solutions/mediation)

| Claim | ₹2,500 registration as share of claim | ₹5,000 illustrative full schedule as share of claim |
|---|---:|---:|
| ₹5,000 | 50% | 100% |
| ₹10,000 | 25% | 50% |
| ₹35,000 | 7.1% | 14.3% |
| ₹75,000 | 3.3% | 6.7% |

Always compare the proposed route with continuation of usual practice. Expected added value equals expected net cleared cash with the intervention, less expected cleared cash without it, less incremental costs. Weight registration, consent and settlement fees by the likelihood each stage triggers them. Include cash forfeited through concessions, taxes on fees, operator time, and payment timing in the respective cash or cost terms once. Show downside spend when consent never arrives. Without measured probabilities, use sensitivity analysis and disclose the assumptions. A person may separately value reduced effort or resolution certainty.

Debitura's public pre-legal terms identify registration, dispute status and partner availability as eligibility factors, with a default minimum and higher minimums in some scenarios. Check fit for a sole proprietor, an individual creator, an unresponsive client, and the relevant Indian region before comparing written quotes. Review fee triggers and direct-payment obligations. [Debitura eligibility](https://support.debitura.com/en/articles/13907537-clients-case-requirements-eligibility-criteria)

The MSME Ministry tracks applications, mutual settlements and disposals. The Parliamentary committee raised concerns about the pace of resolution. Treat government case-status counts as administrative measures. Use [Gate 2](stackivo-collectant-gate2-legal-operations.md) for eligibility and professional review, and measure receipt of cleared cash independently. [Ministry report](https://www.msme.gov.in/static/uploads/2026/05/1bfda06b460e72543530b40817573495.pdf), [Parliamentary report](https://sansad.in/getFile/rsnew/Committee_site/Committee_File/ReportFile/17/215/333_2026_4_10.pdf?source=rajyasabha)

## What to test first

1. **Replay real cases with consent.** Use the planned 10–15 eligible cases, including recent payable exceptions, agency dependencies and old unresolved cases. Obtain both creditor and accounts-payable perspectives where possible. Ask for the last document, the exact current status, and who can change it. Compare operator diagnosis with what finance actually confirms.
2. **Measure the work and the cash.** At 14, 30 and 60 days record staff and creditor minutes, matched cash, partial receipts, concessions, and complaints. Compare by payer relationship with usual practice, including missing and inactive cases in coverage reporting. Treat payer acknowledgements and accepted-for-processing transitions as intermediate measures. Record both amount-weighted cash and case counts so one large invoice cannot dominate interpretation.
3. **Evaluate the cost of human review.** Track handling time for all enrolled cases, including those that fail, and separately for specialist review. At an illustrative ₹600 per operator-hour, 20 minutes costs ₹200 before acquisition, infrastructure and support. If only one in four cases achieves a confirmed blocker removal, those direct costs alone average ₹800 per successful removal. Substitute observed time and conversion before setting price or staffing.
4. **Test professional route viability with written quotes.** Confirm who qualifies, all fees, what happens when the buyer declines, who receives money, and available evidence on cash outcomes for comparable small claims. Obtain separate authorization before opening a live case with any provider.
5. **Test protection separately on new work.** Compare buyer willingness to adopt an advance or funded milestone, time to agree, work lost due to terms, and unpaid amount still exposed at handover. Consider payment protection and acceleration separately from overdue recovery. Qualifying TReDS financing requires counterparty acceptance and participation. [RXIL FAQ](https://www.rxil.in/faqs/)

The first cohort answers whether payable exceptions can be found and closed repeatably at manageable effort. A bigger comparison is needed to estimate cash uplift. The separate old-claim track tests whether a credible, affordable professional handoff exists for the cases that cannot move through the payer’s normal process.
