# Collectant · 60-day simulation

**Synthetic rehearsal.** Every approach receives the same scripted payments and payer events. The comparison measures contact frequency under specific rules. It cannot establish incremental recovery or time saved.

## Follow-up workload

| Approach | Contact attempts |
|---|---:|
| Collectant with simulated human approval | 18 |
| Weekly manual check | 18 |
| Manual check every three days | 19 |

Collectant skipped the third request after an elapsed commitment. It also proposed another request on day three for a payer who paid on day five. The weekly routine avoided that extra request. The net difference against weekly follow-up was zero.

The run recorded 17 deliveries, 1 bounce and 8 deliveries with linked replies. The worker performed 7 scheduled reassessments. Every delivery record was replayed to test duplicate protection.

## Intake, approvals and timing

| Workflow | Approval actions | Actions after intake | Total including intake | Contact attempts |
|---|---:|---:|---:|---:|
| Separate setup and approvals | 36 | 80 | 93 | 18 |
| Combined approval | 18 | 62 | 75 | 18 |
| Checks at intake and combined approval | 18 | 36 | 49 | 18 |
| Same with weekly routine repeats | 17 | 35 | 48 | 17 |

Combining wording and contact approval removed 18 saves. Both audit records remain. All routes had current supporting records at approval time.

Recording payer evidence and contact permission at intake reduced total saves from 75 to 49 (34.7% fewer). All 13 cases had both references available. The operator still checks both sources. Each check deferred until later adds one separate save. The simulation assumes no difference in the time needed to find or verify evidence.

The timing experiment deferred routine requests until seven days after the previous attempt. The missed promise still received a day-six review. One invoice settled before its second request. Two other cases waited until day 14 for their third request. The simulation does not measure the cost of waiting or the effort of monitoring deferred proposals. The default remains three days.

| Changed timeline | Default days | Deferred days |
|---|---|---|
| Split payment | 0, 3, 6 | 0, 7, 14 |
| Silence | 0, 3, 6 | 0, 7, 14 |
| Pays before weekly check | 0, 3 | 0 |

## First delivered email through day 14

| Schedule | Wording | Eligible | Linked reply | Any receipt | Paid in full | New receipts | Balance at delivery | Repeat deliveries |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Default | standard | 11 | 8 | 4 | 2 | ₹1,00,000 | ₹3,85,000 | 6 |
| Weekly routine repeats | standard | 11 | 8 | 4 | 2 | ₹1,00,000 | ₹3,85,000 | 5 |

The first email was delivered on every case except the immediate settlement and the bounced email. The table excludes both. All first deliveries used standard wording, so this run cannot compare different wording. No human time or outside contacts were supplied. The dashboard leaves those medians blank.

## Receipt checkpoints

| Day | Cases | Recorded receipts | Starting balance | Recorded share |
|---:|---:|---:|---:|---:|
| 14 | 13 | ₹1,35,000 | ₹4,55,000 | 29.7% |
| 30 | 13 | ₹1,70,000 | ₹4,55,000 | 37.4% |
| 60 | 13 | ₹1,95,000 | ₹4,55,000 | 42.9% |

5 invoices reached full receipt. The remaining balance includes ₹2,25,000 open and ₹35,000 closed unpaid. All receipts are simulated operator entries. A payer claim, upstream funding report or referral contributes no cash.

## Individual timelines

Numbers in the approach columns are attempt days from enrollment. A dash means no contact. Each invoice starts at ₹35,000 and is ten days overdue.

| Scenario | Collectant | Weekly | Every 3 days | Received | Remaining | Day 60 review |
|---|---|---|---|---:|---:|---|
| Immediate settlement | — | — | — | ₹35,000 | ₹0 | Balance attested as received |
| Promise kept | 0 | 0 | 0 | ₹35,000 | ₹0 | Balance attested as received |
| Promise elapsed | 0, 6 | 0, 7, 14 | 0, 6, 9 | ₹35,000 | ₹0 | Balance attested as received |
| Split payment | 0, 3, 6 | 0, 7, 14 | 0, 3, 6 | ₹35,000 | ₹0 | Balance attested as received |
| Silence | 0, 3, 6 | 0, 7, 14 | 0, 3, 6 | ₹0 | ₹35,000 | Complete the evidence review |
| Full refusal | 0 | 0 | 0 | ₹0 | ₹35,000 | Check referral acceptance |
| Partial refusal | 0 | 0 | 0 | ₹20,000 | ₹15,000 | Review the payment refusal |
| Unverified transfer | 0 | 0 | 0 | ₹0 | ₹35,000 | Check the reported payment |
| Contact objection | 0 | 0 | 0 | ₹0 | ₹35,000 | Stop contact and review options |
| Contested work | 0 | 0 | 0 | ₹0 | ₹35,000 | Closed — unresolved |
| Invalid address | 0 | 0 | 0 | ₹0 | ₹35,000 | Confirm contact authority |
| Agency funding only | 0 | 0 | 0 | ₹0 | ₹35,000 | Case paused |
| Pays before weekly check | 0, 3 | 0 | 0, 3 | ₹35,000 | ₹0 | Balance attested as received |

## How much effort would the drafts need to save?

The dashboard counted 36 recorded actions after intake. These comprise 18 case updates and 18 combined approvals. A recorded action can take several interactions. Neither record counts nor CPU time measure human effort.

At equal attempt counts, multiply the number of additional actions by assumed seconds per action and divide by attempts. The table shows the time each draft would need to save to offset that work, assuming other work takes the same time in each approach.

| Assumed time per extra action | Only approvals extra | All saves including intake extra |
|---:|---:|---:|
| 15 s | 15 s | 41 s |
| 30 s | 30 s | 82 s |
| 60 s | 60 s | 164 s |

These are sensitivity examples, rounded up. Actual additional work is unknown. The comparison excludes onboarding, monitoring, off-platform conversations and unlogged reviews. Measure creditor and operator minutes separately in the [supervised pilot](stackivo-collections-pilot-protocol.md). Compare actual reply and receipt delays during the pilot before changing the interval.

## Reproduce the run

Run `npm run --silent simulate:collections` for this report or append ` -- --json` for the raw results. The command runs in disposable PGlite using a simulated database clock. It exercises the case journal, evidence, wording and contact checks, delivery records, timers and performance query. No production connection, model call, email or real referral is involved.

The simulation processes that day’s events before checks. It accepts every eligible proposal after passing the review steps. The two manual rules start on day zero, skip active promises through the promised date, and stop at settlement, bounce, objection, refusal, dispute, pending claim, pause, closure or referral. Both cap attempts at three. Their schedules are hypothetical. The cases are deliberately selected edge conditions with equal balances, so their mix and recovery percentages cannot be extrapolated to customers.
