# Stackivo Deals | Architecture and implementation assessment

23 December 2026 · Local build verified · Signed-in pilot pending

**A creator can start with an unpaid project and a message from the agency.** The creator confirms who owes the money, how much is still due, the work delivered and a source such as a client chat. The project reference defaults to the deliverables. A due date is optional. An agency’s own terms or an email can supply the facts. There is no requirement to create a client profile, issue a new contract or route money through Stackivo.

Collectant is the starting point. Its job is to help the creator recover the balance with less chasing. After reconciliation, the next offer can reuse the payer context. Negotiator and Reviewer help the creator check scope, usage and payment terms before the next project starts. The creator decides what to accept and what to send. Payments go directly to the creator’s account.

## Try the local build

Run `npm run preview:deals` and open [Deals](http://127.0.0.1:3198/deal-preview). The eight fictional projects start on a sample clock set to 20 December 2026. **Next day** advances the clock. Back returns to the current queue, and Forward reopens the project. Refresh restores the selected sample project with its original data. **Reset sample** clears edits and returns to the list. A project created only in the sample disappears on refresh. The development route returns a 404 in production. Run `npm run build:deals-offline` to generate `out/Stackivo_Deals.html`. The portable sample embeds its assets, disallows network connections and stores no history across reloads.

| Open | Try | Expected result |
|---|---|---|
| Add deal → Unpaid work | Enter ₹35,000 for two reels, choose Client chat and leave the due date blank | The balance appears without an overdue age or a payment request. A later update can confirm the date. |
| Winter launch | Record another ₹11,500 against the ₹15,000 remaining, then review and confirm a documented ₹3,500 deduction | Remaining reaches ₹0. Cash is ₹31,500 of ₹35,000, or 90%. Removing the deduction reopens ₹3,500 with follow-ups paused. |
| [Winter launch](http://127.0.0.1:3198/deal-preview#deal/winter) on a fresh sample | Under **Check a payer reply**, enter “Brand se payment nahi aayi”. Confirm the suggestion and its source. Then review “The brand paid us but we have not paid you.” | The draft changes from checking the dependency to asking which payment run includes the creator’s work. The creator still has ₹20,000 recorded against ₹35,000. |
| Winter launch on a fresh sample | Paste “We already paid. UTR: SAMPLE2375900. Stop contacting us.” Select **Hide detected details**. | The sample reference is replaced with a marker in the editable text. The transfer report and stop request remain available for review. Nothing is saved until the creator confirms it. |
| Product film | Review the reported transfer | Only a credit checked by the creator changes the cash total. A transfer report remains an open check until resolved. |
| [Launch copy](http://127.0.0.1:3198/deal-preview#deal/refusal) | Under **What changed?**, record that the payer acknowledges ₹5,000. Then record a full promise for 22 December if the payer withdraws the refusal. | The first update keeps the refusal open. The promise schedules review for 23 December. Cash received remains ₹0. |
| [Editorial package](http://127.0.0.1:3198/deal-preview#deal/disputed) | Record a ₹20,000 credit with a unique sample reference. Open **Check a payer reply** and paste “We accept ₹25,000 but dispute ₹5,000.” Review the two amounts and save. | The ₹30,000 balance stays open. Editing the accepted amount to ₹24,000 leaves ₹1,000 unconfirmed. Discarding the suggestion saves nothing. |
| Editorial package | Set a private review for 21 December and advance the sample clock by a day. | The project moves from Waiting to Today. Review stays private and no message is scheduled. A new transfer report takes priority over the reminder. |
| Winter launch on a fresh sample | Paste “We dispute ₹5,000. Stop contacting us.” Review both updates, enter ₹5,000 and a source, then save. Resolve the dispute with a separate confirmation. | The draft disappears during review. The payment issue can close independently. The stop request remains in effect and the ₹15,000 balance remains available for reconciliation. |
| Campaign stills | Advance twice to 22 December | The promised day passes before the project returns for review. Advancing the clock never sends a message. |
| Import rows | Try the sample rows and select the eligible ones | Two rows add ₹40,000 to the starting ₹1,06,800. “Next Friday” stays flagged for clarification. |
| Summer campaign and Podcast edit | Compare the proposed terms, then enter a private rate and costs | Reviewer points out changed rights and payment triggers. Negotiator offers a fee or scope discussion. The draft omits private calculations. |

## From work delivered to repeat business

```mermaid
flowchart TD
    A{"Starting point"} -->|Unpaid work| B["Confirm payer and outstanding cash"]
    A -->|New offer| N["Price the work and rights"]
    N --> R["Compare terms and confirm agreement"]
    R --> B
    B --> C{"What changed?"}
    C -->|Refusal or dispute| D["Check evidence and accepted scope"]
    C -->|Transfer reported| E["Check the creator’s account"]
    C -->|No payment| F{"Follow-up eligible?"}
    F -->|No| G["Resolve the hold or wait"]
    F -->|Yes| H["Review a draft and choose whether to send"]
    D --> C
    G --> C
    H --> C
    E -->|No credit| C
    E -->|Credit confirmed| I["Record cash and review any deduction"]
    I --> J{"Balance and checks clear?"}
    J -->|No| C
    J -->|Yes| K["Reconcile project"]
    K -->|Repeat work| N
```

### Decisions the workspace makes

- **Intake** accepts typed details, labelled pasted excerpts and simple acknowledgements. Suggestions identify their source and fill empty fields only. Spreadsheet intake stages up to 50 CSV or tab-separated rows. Use the headings `Payer,Project,Outstanding INR,Deliverables,Due,Source`. Review duplicates, dates and values before selecting rows. The server revalidates and inserts the selection in one statement.
- **Today, Waiting, Terms and Settled** separate urgent checks, scheduled reviews, unconfirmed agreements and reconciled work. A missed commitment prompts review. A repeated request for the same facts stays suppressed. An undated case can record money immediately without inventing a date.
- **Payment follow-up** adapts to missing documents, approval, agency dependence on brand payment, cash constraints and silence. A brand paying an agency does not establish that the creator received money. A refusal stays open for evidence review and a documented change of position. A dispute can track a separately acknowledged amount. A new credit calls for review of how it applies.
- **Agency funding** is a separate fact from a direct transfer. If funding was the blocker or the blocker was unknown, the next eligible draft can ask about the creator’s payment run. If approval or a document is outstanding, that issue still determines the next step. A report of both transfers prioritises the creator’s bank check. Routine chasing remains paused during a pending transfer check.
- **Reply privacy** works locally. A creator can mask common payment references, links, phone numbers and handles in the editable excerpt. The app withholds the hosted review controls while it detects private details. Changing the text resets consent. Names, unusual identifiers and context still require human review.
- **Contact** requires the creator to confirm permission before payment drafts appear. A request to stop contact is respected across matching payer names or linked client IDs. A creator can save a stop request together with a transfer report, dispute or refusal. Resolving the issue leaves the stop request in force. When one reply mentions several issues, the review prioritises contact restrictions and transfer verification. Drafts are editable in English, Hindi or Hinglish. Copying a draft never logs a follow-up. The creator separately records any actual outreach and optional minutes spent.
- **Disputed balances** track only what the payer explicitly disputed and accepted. The rest stays unconfirmed. A credit or correction requires a fresh allocation. The creator can enter the revised amounts together. Local reply suggestions require two explicit INR amounts, fit within the remaining balance and stay editable. Conditions, additional amounts and mixed currencies require manual review. A full credit leaves the dispute open until the creator resolves it.
- **Payment refusals** can coexist with a written acknowledgement for the same amount. Neither changes cash received. Once the payer withdraws the refusal, the creator can confirm a dated promise for the full remaining balance in one update. Earlier evidence remains in the history. An active dispute, pending transfer check, missing due date, pause or contact restriction prevents this shortcut.
- **Private reviews** defer a dispute or refusal to a date chosen by the creator. The date moves the case between queues. It carries no permission to contact the payer. A later update replaces the reminder with the current task.
- **Corrections** preserve the original history. A correction targets the original credit entry and previous amount. Zero removes it from totals and releases its reference. Remove a confirmed deduction before correcting its underlying credit. Reopened balances remain paused. A correction cannot lift an objection or resolve a dispute.
- **Private exports** include a text record with source notes and credit references excluded by default. The optional calendar file groups future checks by day without payer names, amounts or project identifiers. Calendar events are static reminders and can become outdated.
- **Repeat work** starts a fresh offer. Negotiator uses hours, private rate, expenses and creator-entered prices for usage and exclusivity. Reviewer compares fee, scope, rights and payment triggers across versions. The creator confirms the chosen version and source, then subtracts prior credits before starting a new balance. These checks cover entered fields and cannot interpret a whole agency agreement.

## How it fits into Stackivo

All 20 catalog entry routes require authentication and an active workspace. The product shell separates private workspaces from the four accountant-accessible areas. Invoices, Collections, Compliance and Organizations share the latter layout. These layouts stay separate because Next.js can reuse layout state across navigations. A route inventory test checks the accountant boundary. Permissions, plan entitlements and row-level security still apply within each product.

The invoice list is available before business setup. Starting a new invoice takes the user through setup when needed, then returns to the requested action. The single-screen setup accepts known tasks and narrowly validated invoice and client IDs. The client and invoice pages resolve access again in the current workspace. Signatures remain a separate prerequisite for documents that use them.

Collections lists Stackivo invoices. The empty state links directly to Collectant for unpaid work agreed elsewhere, avoiding a duplicate bill. Paused balances remain in totals. An unverified payment report takes priority over a reminder. Manual reminder email and WhatsApp preparation read the current contact and claim status. A WhatsApp draft still requires the user to send it in WhatsApp.


| Layer | Current implementation |
|---|---|
| Workspace | Open Collectant at `/dashboard/collectant`. Older links to `/dashboard/deals` still work. Track payment on a client profile opens intake with that payer linked. A user can also start with an external balance without creating a shared client. Only requested and linked client records are loaded for this view. |
| Setup | The standalone layout checks the profile and workspace membership without completing business setup. Client work can start immediately. Opening a new invoice from Clients can carry one client ID through business setup. The invoice page rechecks visibility using the session and the current organisation before prefilling the recipient. |
| Shortcuts | Migration `0122_product_shortcuts.sql` stores one menu selection per user and organisation. A revision protects against overwriting a newer menu. Menu choices never grant access. |
| Access | `server.ts` resolves the signed-in actor, active organisation and owner, admin or member role. Server actions recheck scope. The history is private to that actor within that organisation. |
| Storage | `repository.ts` and migration `0121_private_deal_records.sql` use a bounded append-only JSON history, up to 300 entries and 512,000 bytes per deal. The database checks actor, organisation, date in India, append order and active credit references. Updates use the expected revision. Concurrent edits require a refresh. |
| Workflow | `model.ts` replays validated events into the existing Collectant workflow using integer paise. `plan.ts`, `recovery.ts` and `drafts.ts` derive next steps, review dates and permitted copy. The app never initiates a payment or automatically sends a message. |
| Native invoices | `invoice-index.ts` scans visible sent, viewed, overdue and partially paid INR invoices using the native settlement calculation. It retains normalised payable references and the five earliest amounts and dates for display. A matching reference blocks a new external balance, import or outreach. Existing records stay separate so a potential match cannot silently erase a balance. |
| Invoice outage | If matching is unavailable when the page opens, the creator sees a warning and can still track a single external balance or record a credit. The server retries matching on intake. A confirmed match still blocks creation. Imports, draft copying and outreach stay on hold until the invoice list is available. |
| Read integrity | `paging.ts` checks ordered ID pages against the initial visible count. A short page alone cannot end the scan. A failed read is distinct from an empty desk. Invalid or future histories produce an incomplete warning, affected totals are excluded and outreach is held. |
| Interrupted saves | A write with a lost or ambiguous response triggers a new, read-only check under the same actor, organisation and India date. Only an exact match of every validated history counts as success. The client never automatically resubmits the write. An incomplete or changed history requires a refresh. |
| Navigation | A fragment selects a view or an opaque project ID already present in the authorised records. Names, balance amounts and draft text stay out of the fragment. A successful intake replaces the new-project form in browser history. |
| Freshness | The signed-in Copy draft button checks the actor, workspace, date, revision, eligibility, linked profile, other objections and invoice matches again. Only the ID, revision and day are supplied by the browser. Draft edits stay local. Separate checks guard contact authorisation and logging. A refresh signal between listening tabs contains no deal data. |
| Assistance | Local intake and reply rules work without an AI provider. Optional Groq review accepts a short, explicitly approved reply excerpt. It requires both organisation allowlists, an approved matching model, provider credentials and rate limiting. The server checks access and the case before rate limiting, again before inference and again when the response returns. It checks journal length and workflow revision independently. The full excerpt is also checked for common negations, conditional promises and payments to other recipients. Suggestions require human confirmation and cannot record receipts. |

The hosted reply controls use `STACKIVO_DEALS_AI_ORG_IDS`, `STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS`, `GROQ_MODEL` and `STACKIVO_COLLECTIONS_AI_APPROVED_MODEL`, along with the existing server-side provider and rate-limit configuration. Keep the feature off until the model and privacy review is complete. A user must still remove identifying details. Automated screening cannot identify every sensitive passage.

For wider context, see [system architecture](stackivo-system-architecture.md), [Collectant technical architecture](stackivo-collectant-technical-architecture.md) and [pilot protocol](stackivo-collections-pilot-protocol.md).

## What the numbers mean

The recovery panel uses each project’s original outstanding cash when tracking began. Only projects old enough to complete a 30-day or 90-day window enter that window. The numerator counts recorded credits within the window. Later corrections restate the original receipt. Promises, payment screenshots, deductions and upstream transfers contribute zero cash. Follow-up effort reports recorded minutes alongside coverage so missing time stays visible.

These figures describe user-recorded outcomes. The pilot still needs to estimate how much extra cash Stackivo helped recover, how much effort it saved, how often an inappropriate follow-up occurred and how many creators brought a second project. Report sample size, opening balance and case age. Keep native and external totals separate.

## Verification and outstanding release work

**Local checks on 21 December 2026** passed 415 tests, TypeScript, targeted ESLint, design tokens, client environment and admin checks, collection simulations and the pilot rehearsal. The production webpack build generated 74 of 74 static pages with existing warnings about dynamic imports in the portal and the Edge Runtime deprecation. Browser checks covered 320 and 360 pixel layouts, an undated balance, contact objections, credits, deductions and reversal, revised disputed amounts, refusal acknowledgements, payment promises, private reviews and combined stop requests. Back, Forward, selected-project reload and signed-out redirection to login were verified in the browser. The offline file was rebuilt.

Reproduce the checks with `npm run trial:deals`, `npm test`, `npm run type-check`, `npm run verify:design`, `npm run security:client-env`, `npm run verify:admin-actions`, `npm run simulate:collections`, `npm run trial:collections` and `npm run build -- --webpack`.

### Checking a pilot environment

Run `npm run check:deals` from the repository root. It reads the development environment using the Next.js environment loader. It lists missing settings by name and makes no network requests. Add `-- --production` to check the local production settings. The preview command uses placeholders that cannot establish a signed-in session.

- **Workspace** checks `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Missing or placeholder settings give a nonzero exit status. Passing this check says nothing about deployed migrations or sign-in.
- **Optional review** reports the separate provider, server configuration, model approval, rate limiter and overlapping workspace lists. Use `npm run check:deals -- --require-ai` to require these settings too. The existing Groq and rate-limit adapters load the shared server environment, which expects `SUPABASE_SERVICE_ROLE_KEY`. Never place this key in a public variable. Deals queries use the signed-in Supabase client.
- **Local status** on 21 December 2026 was missing the three workspace settings and the optional review configuration. The test run used synthetic configuration, an intercepted provider request and a simulated limiter. No live account, provider or remote database was used.

### Repeatable database rehearsal

Run `npm run trial:deals` from the repository root. No network service, credentials or customer data are used. The command creates a disposable PostgreSQL database with PGlite, runs the role and organisation functions from migrations 0098 and 0102 and applies migration 0121. The test transport converts a limited set of requests from the installed Supabase client into parameterised SQL. Fixture identities and request headers are scoped to each transaction. The database closes and reopens on disk and the temporary directory is removed after the rehearsal.

| Check | Local result |
|---|---|
| Hosted review request | The real Groq adapter built its HTTP request under interception. The user message contained just the approved excerpt, a synthetic speaker and a fixed reply identifier. No ledger entries, case IDs, actor IDs or tools were attached. Rejection of the approved model did not select another one. |
| Case changes during review | A private reminder changed the journal length during rate limiting and prevented the request. A ₹10,000 credit during simulated inference discarded the suggestion and left ₹25,000 outstanding. Membership revocation blocked the result even with a cached role. |
| Refusal to promise | The simulated session saved an acknowledgement, a private review and a full ₹35,000 promise. Reloading showed the promise and zero cash received. |
| Revised dispute | After a ₹10,000 credit against ₹35,000, a ₹5,000 dispute and ₹20,000 acknowledgement preserved the ₹25,000 balance. The database rejected over-allocation and invalid field combinations. |
| Paired objection | A dispute or refusal saved with a stop request blocked subsequent outreach on a matching project even after resolution. A private credit still succeeded. |
| Durable partial payment | The ₹35,000 case still showed 90% cash, a documented ₹3,500 deduction and zero remaining after reopening the database. |
| Access scope | Two people in one organisation and one person in two organisations could reuse identical project IDs and credit references while seeing separate histories. Revoking one membership prevented new writes without affecting the other memberships. |
| Import | A conflicting final row rolled back the selection. Valid rows survived a forced two-row page limit. |
| Two sessions | Two competing writes at the same revision produced exactly one accepted final credit. PGlite serialises database execution. Hosted concurrent transactions still need a separate check. |
| Lost response | A simulated connection loss after a committed ₹12,500 credit resulted in a single write. A different credit reference, inaccessible data or a changed batch failed confirmation. |
| Outreach | A newly matching invoice or a second case with a contact objection blocked draft copying. Recording a private credit stayed available. Direct SQL rejected outreach without authorisation and objections matched by client ID or normalised payer name. |
| Invalid input | Unknown fields, whitespace-only sources, invalid blockers, malformed dates and incorrect credit target types were rejected. Earlier entries remained readable. |

The fixture provides simulated sessions and minimal client and invoice tables. It does not run Supabase Auth, PostgREST, production invoice policies or an external AI model. It cannot establish actual recovery rates. The independent repository tests also simulate failed or incomplete API responses.

| Before inviting creators | Acceptance check |
|---|---|
| Rehearse migration and access | Apply the prerequisites and 0121 to a disposable Supabase project. Sign in as two users across two organisations. Test role revocation, unauthorised reads, real session headers, reloads and exact balances. |
| Check concurrent use | Test midnight in India, two tabs and two devices. Change contact permission, enter a credit or issue an invoice while a draft is open. Check that the app blocks stale copying and writes. A person can still manually select visible text. Separate reads and writes cannot guarantee an atomic snapshot across devices. |
| Reconcile identities and obligations | Names and references can collide or miss aliases. Introduce explicit matching, one balance owner and a reversible history before combining ledgers or sharing team records. A private credit is a creator attestation. Different references can describe the same transfer. |
| Protect customer information | Verify telemetry masking, retention, export and deletion. Strengthen the database write interface before allowing downstream automation. Direct database writes can bypass some application-level workflow checks. |
| Check performance | Measure large workspaces. The browser currently receives all valid deal histories, and draft checks reread them. Move to paged summaries, indexed reference checks, detail on demand and versioned replay before broad rollout. |
