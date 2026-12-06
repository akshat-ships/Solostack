# Stackivo Collect — supervised pilot protocol

## Purpose and entry gate

Test whether a supervised case-resolution process improves time to cash and reduces the freelancer's own collection effort compared with existing practice. This is an operational pilot, not a guarantee or a launch claim. Validate migrations, test the allowlisted workspace, and obtain participant consent before involving any real case. No new autonomous messaging, recovery authority, or external data sharing is part of the pilot. Existing payment obligations and normal reminders remain unchanged.

## 1. Recruitment and intake

Recruit 10–15 consenting freelancers/agencies, targeting 15–30 eligible overdue invoices across multiple payer relationships. Ask for factual, redacted timelines for cases involving unresolved administration, broken payment commitments, ghosting, upstream agency dependency and disputes. Do not recruit only easy cases, exclude unresponsive failures, or ask a payer for unrelated information.

For every screened case record eligibility, original invoice currency and collectible cash, age of overdue balance, payer relationship grouping, administrative/financial blocker if confirmed, payment history, disputes, prior contact count and consent scope. Capture missing information as unknown. Do not enter unverified assertions as evidence. Record exclusions with a reason.

Freeze the initial collectible cash and ledger baseline before any pilot intervention using the prospective enrolment flow. Cases without a valid baseline are historical learning cases, not prospective outcome observations. Limit the trial to the allowlisted consenting workspaces. Obtain separate consent for any human operator contact and review the applicable professional requirements before a managed recovery handoff.

## 2. Comparison design

Use a small feasibility pilot first. Where participants agree, assign payer relationships (not individual invoices from the same payer) to either supervised case resolution or usual collections practice. Stratify before assignment by overdue age and currency; balance exposure size where possible. Record the assignment before any intervention, and do not change it because a case looks difficult. All invoices from a payer follow the same arm to reduce spillover.

* Supervised arm: operator records evidence, reviews the Stackivo recommendation and, with explicit permission, performs appropriate routine actions manually. Use the normal invoice ledger for payments.
* Usual-practice arm: keep existing reminders and ordinary freelancer collection activity. Do not intentionally delay or prevent payments or necessary contact. Capture the same baseline, time checkpoints and work effort.

Neither arm gets automated sends from this pilot. Current product cohort reports contain prospective cash observations but do not implement arm assignment, a control cohort, consent registry, or causal estimation; maintain those trial records separately with access limited to authorised operators until dedicated instrumentation is validated. If random assignment is impractical, use comparable concurrent cases and report selection bias explicitly. Historical comparisons alone are exploratory.

## 3. Outcome schedule

| Measure | Definition |
|---|---|
| Primary cash outcome | Ledger-recorded post-enrolment collectible cash by day 30 divided by original collectible cash for the full mature enrolment cohort, per currency |
| Secondary cash outcomes | Same at days 14 and 60; days to first recorded post-enrolment cash; proportion fully settled through ledger, separating credit/TDS |
| Freelancer effort | Minutes spent on payment work, number of manual contacts, and number of administrative interventions per case |
| Operator effort | Minutes spent reviewing, coordinating and resolving each case |
| Safety and relationship | Incorrect balance/contact, duplicate communication, complaints, disputes mishandled, relationship deterioration/termination, and data exposure |
| Feasibility | Evidence completeness, payer responses, case eligibility, and ability to record valid outcomes |

Collect cash outcomes at pre-specified checkpoints. Use cleared payment evidence where available; a manual ledger entry alone is an operator attestation. Record bank/provider verification separately when consent and relevant access exist. Do not mix currencies. Late-recorded payments can revise a previous observation; document corrections. A cancellation, credit note, or TDS record is not cash collection. Treat unavailable outcomes as unavailable and keep their denominator; do not equate them with successful recoveries or zero cash. Any required privacy deletion takes priority over reporting; disclose loss of cohort coverage and suppress unsupported comparisons.

## 4. Decision and stop rules

Pause a case immediately at the creditor's request, pending payment claim, genuine dispute, unverified contact, or new evidence that changes the advice. Stop and review if the payer objects to contact. Do not threaten, impersonate, shame, contact unrelated third parties, or invent legal consequences. Refer disputed or unresolved claims only with authorisation to an appropriate professional. No external referral is necessary to participate in the pilot.

Review the operational results weekly; the comparison hypothesis is evaluated only at the pre-specified mature checkpoints. Record all failures. Assess whether incremental cash outcomes and freelancer time savings justify further work, with uncertainty and sample size reported per arm and currency. A small pilot can demonstrate feasibility, not a statistically robust product-wide recovery rate. Continue into controlled AI extraction/drafting only if review accuracy and user experience are acceptable, and investigate payment collection mechanisms separately if human intervention remains unsuccessful.

## 5. Minimal trial record (restricted internal use)

Use an opaque pilot participant ID and payer-group ID, not names in research exports. Maintain the consent record separately from the case ledger. Required fields: enrolment ID, arm, enrolment timestamp, original cash/currency, overdue age band, blocker, status at each checkpoint, ledger-observed cash, verification type, freelancer minutes, operator minutes, contact attempts, complaints/adverse events, missing-data reason and withdrawal. Retain only the evidence relevant to the case; never transfer unrelated personal data into model prompts or a shared payer blacklist. Define retention and erasure terms with participants before recruitment.
