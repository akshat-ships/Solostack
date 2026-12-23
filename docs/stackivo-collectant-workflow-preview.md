# Collectant workflow preview — application slice

**Recovery update (17 December 2026).** Record a full or partial refusal during intake or later. The [recovery workflow](stackivo-collectant-end-to-end.md) tracks a professional referral separately from closure. No documents are shared and no professional is contacted.

Date: 6 December 2026. Prototype route: `/dashboard/collections/collectant` (from Collections → Try Collectant). Active workspace owner, admin or member only, plus explicit server-side `STACKIVO_COLLECTANT_PREVIEW_ORG_IDS` allowlist. Disabled by default; add the test workspace UUID to `.env.local` for local preview and restart the dev server. Existing Collectant pilot, invoices, reminders, accounting and onboarding unchanged.

## Current implementation

The preview uses fictional cases. Saving is optional and local to the browser. The separate AI lab can process a predefined fictional sample with explicit consent when enabled. Do not enter actual client details or financial evidence. The tentative UI is a workflow validation harness, not standalone production activation. It uses Stackivo semantic tokens and existing UI components. The M2 migration remains outside deployable migrations.

| Job | Implemented preview behavior | Still required for production |
|---|---|---|
| Bring existing unpaid invoice | Manually attested collectible cash, supported currency, original external reference, payer, due date; duplicate payer/reference rejection | Workspace-scoped source identity, native lookup, durable reference and duplicate reconciliation |
| Collect | Blocker-specific next task, contact check, action approval vs actual completion, bounded attempts, review date, promise monitoring | Durable action receipt, channel/authority verification, coordination with existing reminders |
| Recover | Agreement, delivery and obligor reference checklist; dispute and objection stops; referral tracking and explicit unresolved closure | Source-grounded excerpts, consent/retention, appropriate professional handoff review |
| Coordinate | Agency dependency task, upstream claim separately recorded | Verified contracted obligor and authorized agency contact; never infer brand obligation |
| Reviewer | Deterministic missing-reference/claim/objection assessment | Evidence provenance and human confirmation, model evaluation for optional extraction |
| Verifier | Distinct unverified claims, operator-attested receipt, partial cash and promise reconciliation; no independent-verification claim | Scoped ledger/bank matching, external evidence verification and receipt allocation across cases |
| Outcomes | Attested cash received and remaining by currency, includes unresolved closed cases | Frozen cohort, durable verified outcomes, observation over time and real pilot evaluation |

## Workflow invariants

- All updates compare expected case revision, reject backdated events and clear action approval on change. For a manual intervention, approve the current action then record actual completion separately, on the same simulation day. A changed review date requires fresh approval. No send function exists.
- Contact objection permanently stops communication inside this preview; no workaround. Dispute, pending claim, pause, missing evidence and absent contact authority block proposals. The existing deterministic policy supplies cooldown, bounded attempts and promise-wait decisions. After partial cash changes the promise baseline, reconcile explicitly before further proposals.
- A payment claim or reported upstream brand payment never increases cash. Receipt amounts use integer minor units, preserve currency, reject duplicates within a case and reject amounts exceeding the current balance. All cash is explicitly attested (not proven). A full attested balance does not settle a pending claim or dispute. Closure without recovery remains visibly outstanding.
- The preview supports a manually determined *starting collectible cash* balance and does not calculate tax, credits, historical ledger movements, payment reversals or legal obligations. Reversals and accounting reconciliation need durable observation events and are not represented as negative cash in this prototype. Do not connect this client reducer directly to database writes; future server command handling must revalidate identity, roles, references, case revision, evidence and authority transactionally.

## How to exercise the preview

1. Open Collections → Try Collectant; choose the missing-document case. Confirm contracting payer, then contact authority. Approve and record a fictional manual action. Advance the simulation review date three days to see the next decision.
2. Use the ghosted case. Confirm agreement/delivery/obligor evidence and record a contact objection; verify that outreach is no longer proposed. Record a referral owner and date. Decline the referral and verify the amount stays open. End the referral and confirm the objection still prevents contact.
3. Use the agency case. Record an upstream funding claim and a reported payment claim. Check that neither increases cash. Resolve the claim and record a fictional partial receipt. Review outcomes by currency.
4. Create a fictional external case, then retry the same payer/reference. Confirm duplicate rejection; enter a promise, advance date, record partial payment and reconcile changed commitment.
5. No production database state, native invoice, message or model call should change. Test each viewport and theme before promoting UI. Browser visual QA and real database/pilot validation remain separate gates. TypeScript, workflow tests and targeted lint passed. Next build compiled and type-checked but failed during page-data collection because `NEXT_PUBLIC_APP_URL` is not configured in this environment; repository-wide design check reports pre-existing drift in unrelated files, with no preview drift.

## Next application work

The [versioned command journal and internal service contract](stackivo-collectant-command-journal.md) are now implemented and used by the preview. The real scoped database adapter and authenticated endpoints remain gated on M2/M3 validation. Expand native source adapter and real external observations, add focused independent entry/onboarding, and move this preview into a durable case workspace. Use the existing bounded model evaluator for Reviewer assistance when qualified. Verifier should consume authoritative payment evidence, not model guesses. Do not publish recovery guarantees or an autonomous execution claim.

## Conditional action chain

The case workflow derives one current decision and a short list of possible outcomes from the selected case revision and simulation day. “Prepare step” selects and focuses the relevant review form. Recording the step requires a reference and any additional fields. Choosing a branch cannot authorise a message, change the balance or append an event. On a recorded change, the preview discards the prior form and recalculates the plan. The timeline preserves the underlying events. The preview does not persist separate plan snapshots or run background jobs.

- For a dated commitment, advance the simulation through the promised day. The review date is the following day. The no-change forecast uses the same decision rules as the current case. An expired date cannot approve the projected action.
- For DEMO-104, record a ₹48,500 refusal, a reported transfer and a ₹38,500 allocated receipt. Resolve the payment claim after verifying the trace. The open amount is ₹10,000 and the original refusal stays visible for allocation review.
- For an agency, a reported brand payment stays separate from seller receipts. A professional declining a referral returns responsibility to the seller for the next choice. Contact restrictions survive referral changes.
- Specialist assumptions remain separate from recorded case evidence. Changing a hypothetical quote or seller preference cannot authorise a branch in the case workflow.

## Saved samples and review dates

Choose **Save samples in this browser** to save the fictional journals and simulation date in IndexedDB. Later case changes and manual date advances save automatically. Wait for the saved status before closing the tab. The preview reconstructs the plan from events and the later of the saved simulation date and current IST date. Draft forms, specialist assumptions and model results remain temporary.

The route keys saved examples by the authenticated account and active workspace. This separates examples in the interface. Anyone with access to the browser profile may still inspect its local data. Use fictional records only. Clearing site data removes the copy. **Stop saving** asks before removing the stored examples and leaves the open tab usable.

Each save checks the previous copy's token in the same IndexedDB transaction as the replacement. A stale tab shows an unsaved warning and cannot silently replace the newer copy. Reloading discards unsaved edits in that tab. Restore validates the format, case heads, source uniqueness, simulation date and event scope before replay. The local preview accepts up to 100 saved cases with the existing journal limit per case. Invalid copies leave temporary examples available.

**Upcoming reviews** lists dated waits in chronological order. **Needs attention** lists actionable cases by review date. The preview recalculates on a case event, a simulation date change, tab focus and a one-minute IST date check while open. An overdue item appears once per case. Opening the preview after a gap catches up without backfilling messages. There is no worker running while the browser is closed.

For a repeatable check, save a fictional case with a referral due four days ahead. Refresh and open a second tab. Advance the first past the review date. Verify the referral leaves Upcoming reviews and appears in Needs attention. Try advancing the older tab one day and check that the newer saved state survives. Remove the demo copy when finished.
