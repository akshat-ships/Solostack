# Collectant server reviews

This is an isolated implementation for external receivables. The browser preview continues to use fictional records. No browser history is imported. Server storage and the scheduled job are disabled by default. The SQL candidate sits outside the deployable migrations and does not touch native invoices, their reminders or M2.

## Shared dashboard

Allowlisted operators can open `/dashboard/collections/cases` from Collections. Use fictional records only. The list includes waiting and closed cases and shows up to 25 cases per page. Open a case to review its balance, suggested next steps and history.

The optional **Payer and contact checks** section lets an operator record the source confirming the contracting payer and the source of contact permission or an objection. Either check can wait. The contact defaults to **Check later** even for a linked payer. A permission or objection requires a source. An objection stops outreach. Both references appear in case history under the original intake, and the case can still be updated through individual review steps.

These entries are operator attestations. The server still requires current independent evidence, route permission, balance and ownership checks for contact approval. A single intake save includes any checks entered there. The performance dashboard counts only subsequent review actions.

Enter a partial or full refusal with its source when adding an invoice. Intake and refusal are saved together. A refusal keeps the case open for review and puts payer outreach on hold. If the payer later reports a transfer, the reviewer sees the claim alongside the refusal. The outstanding balance changes only when a receipt is recorded or another balance adjustment is explicitly made.

The dashboard server action checks the signed-in operator and workspace against the rendered form, rechecks access, and rejects stale revisions and forms from a previous IST day. Retry an unchanged submission with its original request ID. After a workspace change or conflicting edit, reopen the case and review the latest history before resubmitting.

## Importing invoices

Open **Collectant cases → Import CSV** in the allowlisted test workspace. Download the header template, or paste a comma-separated export. Use fictional data only. Preview sends the file to the server for validation and duplicate checks. It creates no cases. Select the rows you reviewed and confirm the totals for each currency.

Each UTF-8 file can contain up to 100 invoices and 128 KB. Keep each invoice on one line. Quote fields containing commas and double embedded quotes. Column order is flexible. Remove unsupported columns after checking whether they contain a restriction or a payment update that requires manual review. Keep invoices with unresolved disputes, pending transfers or other unsupported holds out of the batch until reviewed.

| Column | Meaning |
|---|---|
| payer | Contracting payer. Client and Customer Name are also accepted. |
| reference | Invoice identifier. Invoice Number is also accepted. |
| outstanding | Current unpaid amount in major units, up to two decimal places. Balance Due and Amount Due are also accepted. |
| currency | INR, USD, EUR or GBP |
| due | YYYY-MM-DD. Due Date is also accepted. |
| blocker | Optional. Use unknown, missing_document, approval_pending, cash_shortfall, agency_dependency or unresponsive. |
| payerEvidence | Optional reference confirming the contracting payer |
| contactStatus and contactSource | Leave both empty for later review or record authorized or objected together with the source. |
| refused and statement | Leave both empty or supply the amount refused and the payer’s statement with source. Full and partial refusals both hold outreach. |

The importer checks payer and invoice reference together, ignoring case and repeated whitespace. Every occurrence of a repeated key is blocked. Existing cases stay unchanged, including closed cases. Review any new objections, refusals or receipts on those cases directly. Matching names never link payer histories automatically.

The server checks membership, date, file contents and preview again on confirmation. It saves the selected cases, histories and plans in one transaction. A conflict rolls back the batch. After a lost response, preview the same file again to identify saved cases. Imported evidence and contact notes require the same independent checks as individual entries. Import grants no approval, sends no email and makes no changes to native invoices.

## Collection performance

Open **Performance** from the case list. The membership-checked query covers the entire active workspace, including closed cases. It returns per-case counts, dates, receipt amounts and wording categories without names, case IDs, message text or audit references. Missing history causes an unavailable report. No currency conversion is performed.

- Recorded recovery divides operator-recorded receipts by the original collectible balance. Closed unpaid amounts stay in the denominator and are reported separately from open balances. Promises, transfer claims and upstream funding add no receipts.
- The 14, 30 and 60 day rows each use cases that have passed the end of that IST calendar day since enrollment. Receipts from enrollment through the cutoff count. Later receipts remain in the lifetime totals. Compare rows carefully because their eligible cases can differ.
- Median time to first receipt includes only cases with a receipt. Median days past due uses only fully received cases and counts early or on-time final receipts as zero days late. Both use recording dates.
- Review actions include case updates after intake, wording saves and decisions, and contact reviews. A combined wording and contact decision counts once. Provider delivery events and scheduled reassessments are excluded. Review counts measure recorded activity. Time reports are collected separately.
- Wording categories come from comparing approved text with the standard draft and the four exact suggested alternatives. Other edits are grouped as custom. Only the first delivered email per case determines the comparison group. The report includes cases with a complete window from first delivery through day 14 IST. It counts cases with a linked reply to the first email, any new receipt and payment in full. Recovery divides the sum of new receipts by the sum still due at first delivery. Journal order separates receipts before and after a same-day delivery. Repeat deliveries count all later deliveries in the window, excluding bounces. Cases without a delivery remain in the overall enrollment report.

### Reporting collection effort

After the end of day 14, open the case and scroll to **Collection effort**, including on closed cases. Record total freelancer minutes, total operator minutes and manual contacts outside Stackivo during the dates shown. Include review, administration and chasing. Avoid double counting time across roles. Leave unknown fields blank. Enter zero for a confirmed absence of work. Corrections replace the entire set of totals. Previous versions remain available for audit. Reports leave case revisions, approvals and review schedules unchanged.

Each effort column shows the median among reporting cases and its own reporting coverage. The groups can have different invoice sizes, payment blockers, follow-ups and missing reports. These comparisons describe recorded outcomes for first-email wording. They cannot isolate its effect, measure the impact of an individual later reminder or establish savings against usual practice.

The SQL candidate is intended for a fresh isolated database. Existing rehearsal databases need a reviewed upgrade before use. A production rollout needs independent receipt data, direct effort measurement and evaluation against usual practice.

## Payer-specific suggestions

Open an existing case, select **Add invoice for this payer** and confirm the contracting payer. The new case references the first invoice in that group. The server checks the link against the rendered form and PostgreSQL checks the original enrollment and workspace. Adding a standalone case with a matching name leaves it independent. This rehearsal does not merge or relink existing groups.

The dashboard replays up to ten earlier linked cases in enrollment order, using their latest recorded facts. It compares the final receipt recording date with the invoice due date only on fully received, undisputed balances without pending transfer claims. Data entry can occur after payment. Commitment dates count once per invoice and date. Bounced emails are excluded from reply counts. A missing reply link does not establish silence outside Stackivo.

The test workspace uses the following provisional rules. On a proposal the recommended review step appears first under **What happens next**. Preparing a step leaves the case unchanged. Restrictions, timing and approval requirements remain under the existing case policy.

- Check earlier linked objections first. Two current deliveries at least three days old without a linked reply prompt a contact check even if earlier invoices had replies. A later reply to either thread, a recorded receipt or a reviewed payer update changes which deliveries count. Two earlier manual reminders can also prompt a check. They stay separate from delivery and reply counts.
- Check a transfer before following up on an elapsed commitment. With at least two elapsed dates across the linked cases, the operator can try a payment owner question that retains the current promised amount and date. An elapsed date alone cannot establish nonpayment.
- For routine status requests, a reply recorded after the latest delivery points back to the existing thread. Otherwise repeated elapsed dates, unanswered earlier open invoices, late receipt patterns and prior replies inform the suggested check. A majority of late final receipt records across completed invoices requires at least two late cases before a cutoff question appears.
- A refusal keeps outreach suspended. Compare the amount with the current balance to distinguish a full refusal, a partial refusal and a refusal that needs reconciliation after later receipts.

Try an alternative question in the original unsaved draft or restore the original. Saved wording stays unchanged. Prior invoice references and amounts stay out of the suggested text. Suggestions refresh when the case is opened. No history is sent to the model.

## Reviewing email wording

When a case has a contact proposal, Collectant prepares a suggested email using the current balance, due date and payment blocker. For a missed commitment it includes the promised amount and date. The operator can edit and save the body, approve the wording or withdraw approval. Save edits before recording another step.

The server replays the case before saving. PostgreSQL locks the case and checks both the case revision and the wording version. Each review records the exact subject and body, actor and timestamp in `collectant_private.copy_reviews`. A change to the case, template or IST date requires fresh review. Prior wording stays in the database for audit. An already-open page can show an older version until refreshed, but stale edits cannot overwrite a newer review.

When the intervention planner verifies an eligible route, review the route and exact message together. **Approve wording and contact** records both decisions in one database transaction. If either write fails, neither approval is recorded. An identical retry by the same operator returns the existing decision. Changed wording or source records require fresh review.

**Approve wording only** remains available during a contact hold or when the reviewer wants a separate contact decision. It never authorizes contact. A successful contact review records the operator and proposal in `collectant_private.contact_reviews` with a flag indicating whether the operator approved both together. Neither path sends email or counts an attempt.

## Contact review sources

The server-only `publishReviewSources` adapter accepts a versioned set of fictional records for a specific workspace, case revision and IST day. It expects an opaque email route and permission status, a reconciliation result with amount and currency, the complete evidence journal and confirmation of follow-up ownership. The caller must supply the last source version, starting at zero. A refresh can append evidence but cannot drop or replace history. Live permission and bank feeds are unconnected. Without a fresh source record, the dashboard shows a hold. Operator notes alone cannot clear it.

The reviewer sees the reason for a hold or the eligible route. On approval the server checks the current case, wording, evidence and proposal again. PostgreSQL locks the case and compares the copy and source versions. A new source record, changed case, new IST day or withdrawn wording invalidates the previous review. Withdrawing and approving identical wording still requires another contact review. The test workspace uses its existing operator roles for both reviews. Production authorization and delivery require separate integration and review.

## Email outcomes and replies

The internal `reconcileCollectantEmail` function accepts an approved case target, a workspace-unique message ID and a trusted record resolver. No provider is connected. The rehearsal uses fictional final delivery or bounce records. Ordinary dashboard commands cannot create delivery records.

### Rehearse a submission and recover a lost acknowledgement

Use the fresh isolated SQL candidate and a simulated provider. The workspace must appear in both `STACKIVO_COLLECTANT_SERVER_ORG_IDS` and `STACKIVO_COLLECTANT_DISPATCH_ORG_IDS` for submission. No dashboard action or scheduled job submits messages. The Gmail metadata connection supplies no sending capability.

1. Call `submitCollectantEmail` from the trusted server with the reviewed target, approval token and provider. The service reloads the wording and contact checks. Under a case lock, the database verifies the operator, current IST date, revision, exact copy, source and approval before reserving a unique dispatch ID.
2. The provider must resolve the exact contact reference and version within the workspace, reject changed addresses or permissions, and deduplicate by dispatch ID. It must return the dispatch ID and immutable message ID. Acceptance leaves the journal and attempt count unchanged.
3. For an uncertain response, call `checkCollectantDispatch` with the original target. Lookup uses the reserved dispatch ID and never resends. An unresolved reservation blocks another submission across revisions. Removing the dispatch allowlist disables new submissions while preserving lookup for authorized reviewers.
4. Only an authenticated matching final receipt can close the reservation and update the journal in one transaction. If the day, case, permission or approval changed, or no final receipt exists, keep the hold and investigate with the provider. There is no automatic expiry or manual release in this rehearsal.

Production still needs live validation, multi-thread support and a process for late receipts. A committed reservation cannot recall a message already handed to a provider.

### Isolated Brevo integration

With no injected provider, the server submission entry point requires a separate `COLLECTANT_BREVO_API_KEY` and `COLLECTANT_BREVO_TEST_ROUTE`. Keep both empty unless running an explicitly approved test. The route is a JSON object with `organizationId`, `caseId`, `route`, `contactVersion`, `sender` and `recipient`. Use a controlled test inbox and change the contact version whenever the destination changes. The server checks suppression records, sends the reviewed text to one address, and uses the reserved ID as the tag and idempotency key. No dashboard send control exists.

Open the case to see an outstanding hold. The original sender can select **Check delivery with Brevo** on the original day and revision. This reads provider events only. Tag, sender, recipient and message ID must agree. A single delivery or hard bounce can resolve the hold. Missing, deferred, ambiguous or inconsistent results leave it in place. The approved text comes from the immutable submission records. The event report does not independently verify the received body.

For a follow-up, the original operator must have one verified Gmail delivery. The server reads that thread again before reserving a send and checks the connection and case revision under lock. A new reply, unavailable mailbox or multiple previous deliveries block submission. Brevo message IDs do not identify Gmail sent messages. Brevo follow-ups therefore require a future reply integration. An incoming message can still arrive after the check.

Reference links include [Brevo submission](https://developers.brevo.com/reference/send-transac-email) and [event reports](https://developers.brevo.com/reference/get-email-event-report).

### Verify the final receipt

The resolver must authenticate the provider, access only the current workspace and return the immutable message, email route, approval identifiers and outcome time. The server compares the exact subject and body with the approved copy. PostgreSQL rechecks the approving operator, case, versions and chronology under lock. Replaying an identical receipt returns the previous event. Conflicting outcomes and records received after an approval expires or changes require manual investigation. The current path only accepts same-day outcomes for the approving operator.

Delivery consumes one contact attempt. The existing three-day wait applies when the attempt budget allows another follow-up. The timer reassesses the case without sending anything. A bounce consumes no attempt and requires renewed contact verification. The case history records the message ID and outcome. The email history shows linked reply steps.

To record a reviewed response, choose the relevant case step and select the delivered email under **Reply to email**. Leave the selection empty for independent updates. A linked refusal immediately suspends requests and opens evidence review. A reported payment requires verification. Neither response reduces the balance. Manual classification remains available for every case.

## Gmail thread review rehearsal

This integration is disabled by default. It requires the updated isolated SQL candidate, a separate Google web client and a fictional test mailbox. The existing Calendar and Gmail send-as connection is independent.

1. Supply `COLLECTANT_GOOGLE_CLIENT_ID` and `COLLECTANT_GOOGLE_CLIENT_SECRET` on the server. Register the exact origin of `NEXT_PUBLIC_APP_URL` followed by `/api/google/collectant/callback` as the callback. Use HTTPS except for localhost development. Configure `TOKEN_ENCRYPTION_KEY` with a strong secret.
2. Allow the test workspace in both `STACKIVO_COLLECTANT_SERVER_ORG_IDS` and `STACKIVO_COLLECTANT_GMAIL_ORG_IDS`. Open **Collectant cases** and select **Connect test Gmail**. Google grants mailbox-wide metadata access. The application requests only the metadata scope and checks one linked thread at a time.
3. The server binds a ten-minute, single-use authorization challenge to the signed-in actor, workspace and browser verifier. It encrypts the refresh token and mailbox address together with the connection identity. Only the server exchanges tokens. The case journal receives no credentials.
4. On an open case, **Check linked thread** uses the first trusted delivery recorded by that operator. Its reference must be the actual Gmail sent message ID. The server looks up the sent message in the connected mailbox, binds its thread to one case, and validates the connection again at commit. A sent message alone never creates a delivery event. The existing rehearsal delivery fixtures do not point to real mailboxes.
5. After linking, select **Enable scheduled checks** on that case to opt in. The hourly review job claims up to five due threads per workspace, oldest first. A claim defers another attempt for 50 minutes, including after errors. Larger queues may take multiple runs. A failed check increments the failure count and leaves the case for review. The job still processes ordinary case reviews.
6. **Stop scheduled checks** clears the claim. An in-flight provider read may finish, but its results cannot be committed after cancellation. Case closure also clears the schedule. Reopening requires a new opt-in.
7. On the case list, **Disconnect Gmail** deletes the local connection, pending challenge and linked threads. Existing case history remains. This does not revoke the Google-side grant. Manage that separately in the test Google account.

See the [Google web server authorization guide](https://developers.google.com/identity/protocols/oauth2/web-server), [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) and [thread metadata reference](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.threads/get).

The adapter ignores earlier messages, drafts and sent copies. An exact, unique In-Reply-To match to a recorded sent message suggests a delivery link. This does not authenticate the sender. Missing or ambiguous matches enter review without a suggested link. The journal stores a scoped message digest, timestamp and possible delivery revision. The sync does not store access tokens, headers, subjects, bodies or attachments. Repeating the read skips both pending and reviewed messages.

A new batch invalidates prior approvals and suspends follow-up. Review the oldest pending message in the case editor. Verify the sender and invoice in the original mailbox. Enter a redacted fictional excerpt or a short context note for an unrelated message. Confirm a delivery link only for a verified payer reply. Saving the review applies the chosen facts and removes that item in one revision. After the last review, Collectant reassesses all existing holds. The outcome date for a linked reply is the review date. The incoming timestamp remains separate.

Automated tests use mocked Google responses. Live consent and thread access have not been tested. Scheduled polling uses the isolated review workflow described below. The separate Brevo adapter cannot establish Gmail thread ownership. The adapter reads up to 500 messages and accepts up to 100 new items per sync. Failed reads, missing bindings and oversized threads require manual review. A failed read cannot establish that a thread has no replies. Require a fresh successful check before any future dispatch integration. No live messages are sent.

## Earlier conversations

Open a saved invoice and choose **Bring in an earlier conversation**. Paste fictional, redacted messages for that invoice, oldest first. Use one message per line with an optional YYYY-MM-DD date and a speaker label. For example, try these two lines.

```text
2026-01-05 Me: Following up on the invoice.
2026-01-06 Payer: We are awaiting approval.
```

Local rules suggest meanings for labelled messages. Check every line. Unrecognised lines require a choice or **Skip**. A message can yield multiple items. Check that each still applies and that no reminder is already recorded. Add missing message dates. Supply any current promise date and amount or refused amount yourself. Use **Historical context only** for expired or superseded promises. Up to 30 items of 400 characters each can be reviewed together.

**Preview case changes** shows the next task and total contact attempts. Confirmation saves the included excerpts and original dates in one case revision on the current review day. Editing the text resets the preview. Skipped items stay in the browser. No external model receives the conversation. Review the source for private details before saving.

Prior reminders count toward the cooldown and attempt limit without creating delivery records. A transfer report requires verification and leaves the balance unchanged. Objections, refusals and disputes restrict outreach. The review cannot grant permission, clear a restriction, record a receipt or send a message. Previous approvals expire when the case changes.

## Optional AI reply review

An open case can show **Review a payer reply with AI** when the workspace appears in both `STACKIVO_COLLECTANT_SERVER_ORG_IDS` and `STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS`. The Groq model must match `STACKIVO_COLLECTIONS_AI_APPROVED_MODEL`, with provider credentials and Upstash rate limiting configured. Use fictional, redacted excerpts only. The basic identifier filter cannot guarantee anonymity.

The reviewer consents separately for each preview. Only the excerpt and a synthetic message identifier accompany the classification instructions. Case history, balances and workspace identifiers stay out of the model request. The server checks access, case revision and IST day before and after inference. The preview rejects invented quotes, unsupported fields and commands. A matching quote still requires human interpretation.

Select one suggestion and confirm the quote to save a reviewed step. Enter refused or promised amounts and any agreed date manually. Optionally link the step to a delivered email. Editing the excerpt clears the preview. Saving records the selected quote in case history and discards the remaining suggestions. Review other issues separately. A reported transfer opens verification and an explicit refusal opens recovery review. Neither counts as cash.

The synthetic extraction benchmark now covers 24 conversations, including full, partial and negated refusals. The local rehearsal uses simulated model responses. Run a fresh evaluation of the configured model before enabling this revised prompt for a live pilot.

## How a case moves

1. The server resolves the authenticated account, active workspace, current role and dedicated workspace allowlist. The internal `serverCollectant` service exposes `submit` and `getCase`. It accepts validated case commands. It rejects approval, completion and reserved bank/intervention identities.
2. The adapter reads the authoritative head and replays its events. PostgreSQL checks current membership again, locks the case, compares revisions and commits the event, decision and wake date in one transaction. Concurrent changes force replay. A repeated request ID with identical intent returns its original receipt. The plan captures the current decision, reason, conditional branches, remaining amount and day. No plan authorises execution.
3. Dated waits have a wake date. Once due, the worker replays the current case and calculates a new decision in IST. It compares the event revision, plan version and trigger date before replacing the active plan. A concurrent claim, refusal or closure invalidates the earlier timer. Duplicate workers cannot advance the same timer twice. A timer adds a plan record without fabricating a user event.
4. The internal `collectantInbox()` returns the first 100 current review and proposal plans for the caller's workspace. Every outbound intervention still needs a separate authority check. The inbox is a case summary. Open the case for the separate contact review. Live bank verification and native reminders remain outside this adapter.

## Rehearsal

The dashboard integration test covers duplicate submissions, workspace changes, stale forms, refusal amounts above the outstanding balance and pagination. For a manual check, enter a fictional ₹35,000 invoice with a full refusal, then record a reported transfer. Reopen the case and verify that the refusal remains visible, receipts are ₹0 and ₹35,000 remains outstanding.

Run `npm test` to execute the PostgreSQL checks in `src/features/collections/collectant-postgres.test.ts`. PGlite is a development dependency. The test builds a disposable database with fictional organizations, memberships and roles, applies `supabase/collectant_review_candidate.sql`, closes and reopens it, and removes it after the suite. This checks SQL behaviour and explicitly interleaved writes. It does not validate simultaneous PostgreSQL connections, actual Supabase authentication, the deployed REST schema cache or a hosted cron invocation.

## Activation and limits

Keep the SQL in an isolated environment pending deployment review. The database RPC accepts trusted server metadata and is executable only by the service role and database owner. Never expose raw RPC parameters to a client. Review case retention, actor erasure, evidence permissions, private schema grants and workspace lifecycle before live data. Test with separate real sessions and verify the [native migration rehearsal](stackivo-collectant-m2-rehearsal.md) independently.

The server requires `STACKIVO_COLLECTANT_SERVER_ORG_IDS` with comma-separated workspace UUIDs. A separate GitHub Actions variable `COLLECTANT_REVIEWS_ENABLED=true` enables the workflow on the default branch. It needs `CRON_SECRET` and an HTTPS `CRON_BASE_URL` or `APP_URL` pointing to the same isolated deployment. A scheduled GET to `/api/cron/collectant-reviews` at minute 17 of each hour requires the bearer secret. Only aggregate counts enter the cron registry. No payer messages or notifications are sent.

A run scans up to five pages of 20 due cases per enabled workspace. Invalid histories stay due and failures return HTTP 503. Correct repeated failures before the pending queue fills. Later runs catch overdue work. These bounds are initial rehearsal settings. Monitor latency and backlog before increasing the cohort.
