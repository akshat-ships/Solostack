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

### Isolated controlled comparison rehearsal

Run `npm run --silent trial:collections` for the [fictional rehearsal](stackivo-collectant-trial.md) or add ` -- --json` for aggregate metrics. The command opens disposable PGlite storage. It uses scripted inputs and fixed demonstration draws. No participant is enrolled in the live product. The native dashboard and the external case review dashboard remain separate.

The prototype accepts one prospective batch per trial, up to 30 invoices. A trusted caller supplies the enrollment instant, reconciled invoice and ledger snapshots, opaque payer and consent references, and explicit attestations of prior consent to assignment and absence of earlier intervention. Those attestations are test inputs. A live adapter would need to verify them and derive payer identity, timestamps and ledger snapshots from trusted records.

1. Group all invoices for each payer, including across currencies. Match groups with the same set of currency and overdue bands (1–30, 31–60 and 61+ days). Sort by outstanding cash within each currency and pair adjacent groups. Mixed-currency profiles use the configured currency order without exchange rates.
2. Draw one independent bit per pair. Assign opposite groups within a pair. An odd payer in a stratum gets an independent draw. Separate strata may be imbalanced. The database commits the full assignment before returning it and blocks repeat enrollment of the same invoice in that workspace.
3. Compare by original assignment. At each checkpoint divide measured receipts by frozen cash within currency. Withhold the difference if an arm is empty or a mature outcome is missing. Summarize missing evidence by reason. A lost assignment invalidates the report. Compute the day-30 freelancer time difference as usual minus supervised only with complete reports. Operator time, contacts and incident counts include their reporting coverage.
4. For day 30, enumerate every allocation permitted by the design for up to 15 draws per currency. The two-sided randomisation test counts absolute gaps at least as large as observed under the sharp null of no effect, conditional on having both arms. Above 15 draws the test is omitted. Days 14 and 60 are descriptive.

The command validates assignment and reporting mechanics only. It does not apply a collection strategy, attest consent, verify bank receipts or persist live observations. Before real use, validate workspace access, consent and withdrawal handling, retention, safety monitoring, and prospective capture in both arms. Keep the separate first-email wording report out of this comparison because it excludes cases without a delivery.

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
