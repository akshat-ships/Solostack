# Collectant specialist assessment preview

Date: 6 December 2026. Builds on [the specialist capability contract](stackivo-collectant-specialist-capabilities.md). The existing allowlisted `/dashboard/collections/collectant` route now has a **Specialist assessment** mode per case alongside **Case workflow**. This is an interactive fictional-data lab, not a live agent or independent product launch.

## What can be tested

| Surface | Behavior |
|---|---|
| Combined recommendation | Calls the same `planCollectantResolution` capability using the selected sample case revision, evidence records and optional bank scenario. Displays the responsible capability and next task. |
| Reviewer | Load sample reviewed references, add typed facts with reference, source kind, candidate/reviewed status and recorded revision. Inspect evidence conflicts, missing facts, reported disputes/objections and document acknowledgments. Remove/reset fictional inputs. |
| Verifier | Select posted, claim-only, duplicate/reversal, previously allocated, wrong-payer, historical, competing-case or reversed scenario (or turn assessment off). Enter credit amount/currency and optional claimed amount. Inspect match proposal or precise hold reason, including projected remaining balance. |
| Separation | While the lab is open, the normal journal action form is not rendered. The displayed case balance, journal, approvals and actual workflow are unchanged. The lab is independent of the base workflow status in the list. No receipt allocation or contact is performed. |

All case and evidence data stays in React session state. Leaving the assessment mode, selecting another case, changing revision or advancing the simulation day resets the lab inputs. No database, bank connection, local storage or client communication. The optional [AI conversation analysis](stackivo-collectant-reviewer-ai.md) sends only a predefined fictional excerpt after explicit consent and model qualification; case/evidence state never reaches the provider. Do not enter any real payer or payment information. This is a diagnostic harness; false evidence in the lab has no authority and is not saved to the real workflow.

## Quick walkthrough

1. Enable the dedicated preview allowlist in `.env.local` as described in [the workflow preview](stackivo-collectant-workflow-preview.md). Restart the local app and open Collections → Try Collectant.
2. Choose the ghosted sample case, then **Specialist assessment**. Initially Reviewer flags missing evidence. Load reviewed sample references; inspect how the holds change. Add a fictional contested-delivery fact or contact objection and inspect the hold. Removing a fictional input is only a lab reset, never an actual dispute resolution.
3. Clear the objection, choose a posted bank credit, enter a partial amount and assess. The result is a proposal and projected remaining balance. Actual sample balance remains unchanged. Try duplicate, already allocated, wrong-payer, historical, reversed and competing case scenarios; each needs manual review. A different currency, overpayment or claim amount mismatch also needs review.
4. Choose the agency example and load reviewed references. The upstream claim is displayed as a report, not cash. On a missing-document case, enter a sample document request and a later recorded acknowledgment (only if the current case has enough revisions; same-revision acknowledgment is deliberately insufficient). The base journal must still record its own reviewed steps before it changes.
5. Return to **Case workflow**. The original action/evidence history and attested balance are preserved. Use that mode to simulate approved and completed manual interventions. No production behavior is changed.

## Validation

TypeScript and targeted ESLint passed; all 218 repository tests passed, including five new specialist demo adapter tests that exercise scope, fixture branches, evidence holds, unchanged state, and closed balance handling. Design-token checks report existing unrelated repository drift; no new drift in preview files. The browser UI has not been visually verified in this increment; authenticated runtime and actual database validation remain outstanding.

## Next increment

The [AI extraction adapter](stackivo-collectant-reviewer-ai.md) is now implemented for fixed fictional samples. Next define actual evidence review and supersession journal, allocation transaction and authenticated persistence before promoting the lab. The Groq model gate stays disabled until evaluated.

## Recovery options

In Specialist assessment, open a fictional refusal or silent case and load reviewed sample references. Try a ₹10,000 open balance refused in full, a ₹6,000 settlement offer and a fixed ₹2,500 fee. Full recovery nets ₹7,500, or ₹1,500 above the offer. Failure costs ₹2,500. Blank fees remain unknown. The fee applies regardless of success. The comparison assumes no cost for accepting the offer and excludes time and delay.

Relationship preferences and prior behaviour are temporary scenario inputs. Compare preserving the relationship with repeated missed dates. Review holds and payment checks take priority. Partial refusals require allocation review. Nothing in this assessment changes authority, shares evidence or records cash.

The planner also uses the case's own dated commitments. When a new commitment or a refusal supersedes a past date, the journal retains the date if recorded cash was unchanged and no claim, dispute or pause was active. After two such dates the preview favours reviewing costs over repeating a request. This threshold is a pilot assumption. It establishes neither nonpayment nor intent. No other case supplies history.
