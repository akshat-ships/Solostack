# Collectant internal product experiments

14 December 2026 • Offline research only

**Prioritise one job.** Take responsibility for the next payment check when a seller has a reachable buyer and an approval, document or billing condition is unresolved. This can happen before the due date. A creator, agency, consultant, developer or service provider can all have this problem. Avoid promising a payment outcome.

## Decision test

Consider a client who promises ₹10,000 next week against ₹35,000. First establish whether the seller agreed to wait on the entire balance. If yes, respect that choice. Otherwise keep ₹25,000 visible for private review. Neither interpretation authorises contact. If a transfer is reported, pause the affected request and verify it. If ₹10,000 is actually received and allocated, reconcile the remaining ₹25,000 before proposing another action. A new promise, an attested receipt and a verified credit are different events.

Now add a report due tomorrow. The seller says “do not contact them until Friday”. Keep the contact hold and prepare the evidence privately if permitted. A full case pause stops both. If the buyer generates invoices automatically, check the approval required for generation before requesting another invoice.

These distinctions explain why a single next action is sometimes inadequate. A useful handover specifies what can be done privately, what must wait, when to return, and which new fact would change that decision.

## Evidence and limits

| Question | Observation | Interpretation |
|---|---|---|
| Desirability | Seven additional facts changed the usefulness of decisions. Supplying them costs time. | Prefer reading existing evidence and asking only the question that changes the next job. Demand and trust remain unknown. |
| Effectiveness | Existing workflow 14/26, experimental rules without extra facts 14/26, rules with supplied facts 24/26 | Context affected these constructed cases. This is not a recovery rate or prediction of real performance. |
| Viability | The assumed approval example has ₹110 combined time value above variable cost before additional fact gathering | Eleven extra seller minutes consume that value. An efficient existing process can eliminate it entirely. |

The fictional cases and expected answers were designed alongside the experimental rules. They deliberately include conditions absent from normal intake. This is a demonstration of useful distinctions, with no independent holdout, no raw-message interpretation, no observed seller timings and no real bookkeeper comparison. The outcomes are selected jobs, not successful executions. The 26 observations include related states of the same scenario.

### Which facts mattered

Remove each fact from the otherwise complete experiment. Count formerly matching jobs that no longer match. This is not a ranked estimate of market prevalence.

| Fact omitted | Matches lost | Smallest useful check |
|---|---:|---|
| Earlier cutoff | 2 | When does the approval window close? |
| Another team member acting | 2 | Is a teammate already handling this? |
| Unallocated transfer | 2 | Is there money that may already cover this bill? |
| Scope of a payment hold | 1 | Does the seller want to wait on the whole amount? |
| Buyer generates the bill | 1 | Who creates the invoice after sign-off? |
| Prior attempts exhausted | 1 | What has already been tried before handover? |
| Changed route | 1 | What new access makes another attempt useful? |

Do not turn this into a seven-question form. The low-cost hypothesis is to infer candidate facts from the existing engagement, show uncertainty, and ask the relevant question at the decision point. Some facts may never be available.

### Cases that still failed

A seller contact hold and automatic billing each masked earlier approval work. A follow-up experiment kept a private deadline task alongside the main hold or billing check. Both previously missed examples then preserved the deadline without creating an outreach proposal. These are regression checks on known misses. The experiment does not resolve the order of every competing job or validate the actual timing of an automatic invoice.

The private task sweep checked 256 combinations of two blockers, four cutoff dates and five binary conditions. Full pauses, competing ownership and unresolved credits suppressed the extra task. This conservative choice can leave a deadline unseen while reconciliation is pending. A future alternative is an internal deadline warning for the authorised owner while keeping the action blocked.

### Payment and contact boundaries

- 896 checks preserved existing pause, dispute, claim and objection decisions under combinations of extra facts. The promise sweep included 10 partial and four full amounts and 14 explicit whole-case waiting instructions.
- The existing verifier handled 900 variations on three invoices, five credit references, three posting states, five amounts, prior allocation and duplicate records. Each was also checked with the other invoices reversed. Only exact eligible invoice evidence produced a proposal. No assessment authorised execution or independent verification.
- With ₹20,000, ₹30,000 and ₹50,000 outstanding, a ₹50,000 transfer could fit two allocations. The test checks withholding a match without an invoice reference. It does not implement split allocation.
- In a four-invoice example, only A and B were candidates for status requests. A third was under a promise and a fourth under dispute. The experiment does not combine messages. A single authorised review might cover A and B if the buyer, seller, contact, confidentiality and permissions align.

## Economics under a stronger alternative

Use the original hypothetical ₹600 per hour for seller and operator, 22 operator minutes plus ₹40 expenses, and 13 seller minutes. Variable cost is ₹260. Compare 50 minutes of ordinary practice and an assumed efficient 25-minute alternative. Each minute is worth ₹10. No incremental recovery, financing or emotional benefit is counted.

| Extra seller minutes for facts | Total seller minutes | Time value less service cost against 50 minutes | Against 25 minutes |
|---:|---:|---:|---:|
| 0 | 13 | ₹110 | −₹140 |
| 5 | 18 | ₹60 | −₹190 |
| 10 | 23 | ₹10 | −₹240 |
| 15 | 28 | −₹40 | −₹290 |

At an illustrative ₹299 fee the seller initially retains ₹71 of time value. Eight extra minutes erase that benefit. Four extra operator minutes erase the ₹39 service contribution. These are break-even diagnostics, not pricing guidance. If the alternative already takes 25 minutes at the same time valuation, even removing all 25 minutes would yield ₹250 against ₹260 variable cost. A different cost structure or additional measurable benefit is needed.

**Recommendation.** Prioritise sellers who repeatedly coordinate a real approval bottleneck. Keep a separate private assessment for old balances. Test whether relevant context can be extracted cheaply before broadening automation. No interview, external API, live payment, outreach or product change was part of this experiment.

## Reproduction

From the project root with dependencies installed, run the following on Node 26.13.1. The loader uses placeholder settings with this minimal environment. It emits a deprecation warning for module registration.

```sh
run_collectant_research() {
  env -i PATH="$PATH" HOME="$HOME" node --experimental-strip-types --conditions=react-server --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --import ./scripts/eval-register.mjs "$@"
}
run_collectant_research --test 'src/features/collections/*.test.ts'
run_collectant_research research/collectant/internal.mjs | cmp - research/collectant/results.json
run_collectant_research research/collectant/replay.mjs | cmp - research/collectant/replay.json
```

The original [first experiment](internal.mjs) and [results](results.json) include the separate 16-case diagnostic, 3,456 workflow states and economic grid. The [second experiment](replay.mjs) and [results](replay.json) contain the newer 26-case comparison. The two sets are different and scores cannot be compared as a trend. “privateOnly” means experimental rules without supplementary facts. “withFacts” means those facts were manually supplied. All rules in the new experiment are research-only.
