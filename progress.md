# Stackivo development progress

## 24 December 2026

### Live characters, scroll story and depth

Branch `feat/live-crew-motion`, not live until Akshat approves it.

- The four characters are real 3D now (`src/features/crew/live`), rebuilt from the file their pictures came from. three.js loads after the page, and one renderer serves every character. The still pictures remain the fallback.
- Website: the payment story plays as the page scrolls, the hero case can be approved or edited, cards lean toward the mouse, and sections rise into view.
- App: characters react on Home, sign-up, empty screens and the three agents. An agent hops when it finds a detail, coins spin when money is confirmed, and the Collectant total counts to its new value.
- Rules are in `design-system/MASTER.md`, section 11. No new facts, steps or progress are shown.

### Fresh start and agents that open on the job

Branch `fix/fresh-start-agents`, not live until Akshat approves it.

- A new owner's menu starts with Home and nothing else. The first product they open, or the set they pick at sign-up, is saved as their menu. Invited teammates keep the usual menu until they trim it.
- Home opens as soon as a product is chosen. It moved to `(standalone)`, and `requireHome` guards it. Invoices, tax and settings still ask for business details first.
- Add products shows what someone has, up to three that fit it, and folds the full list away. The New menu and the phone bar only show chosen products.
- Collectant, Negotiator and Reviewer open on the case that needs an answer, with the agent, what it has worked out and what it still needs. With no records, they open on a box for pasting a message.
- `read-message.ts` reads ordinary sentences by fixed rules on the device. It leaves out anything ambiguous, and people check every field before saving. It isn't AI.
- `agent-work.ts` builds the agents' notes from the saved record only. The unbuilt list below still applies.
- `supabase/reset_dev_data.sql` empties accounts and records. It was tested on a throwaway database, not on Supabase.

Not checked: a real sign-up or signed-in pages.

### Whole app and website matched to the approved design

Branch `redesign/full-design`, not live until Akshat has seen it. It covers the website, sign-up, login, setup, Negotiator, Reviewer, every product's main, create and detail pages, client pages, the public profile, settings, help, admin and the products page. Existing forms, required fields, legal text and permission checks are unchanged. Two things moved or were added: sign-up requires an 18-or-older confirmation, and account deletion moved to Settings, Your data and consent.

Preview with `npm run preview:deals`: `/home-preview`, `/deal-preview?mode=`, `/onboarding-preview`, `/product-preview?p=`, `/client-preview?p=` and `/account-preview?p=`. All use fictional data and return 404 outside development.

Designed but not built, and left out of the screens:

- Agents: live log, automatic handoffs, saved tone, reading Gmail replies, a saved negotiation floor and rates, Reviewer's saved usual terms.
- Client pages: optional extras on proposals, a bank transfer tab on invoices, declining an agreement online, a role field when signing, a note when booking, the portal progress strip.
- Account: data download, nominee, email sign-in codes, the data notice in other languages, product update emails.
- Products: week slot picker in Meetings, per-client visibility switches in Portal, "what this job really pays" in Time, task progress on project cards.

Checked: production build with placeholder settings, types, lint, design tokens and 468 tests. Most screens were viewed with fictional data on desktop, phone and dark mode. Not checked: anything with a real account or live data, Pulse, the Organizations list and the project page.

Needs a follow-up: the privacy policy still names the old place for deleting an account, and it and the help pages mention a data export that isn't built.

## 23 December 2026

### Approved redesign: theme, home and Collectant

Akshat approved the final design on 23 December. `design-system/MASTER.md` (v4) now matches it, and v3 is archived.

- Shared theme: cool page ground, white 16px cards, pill buttons and a navy sidebar in light and dark mode. The sidebar lists Home, then the chosen products by category. Quick create moved to a New menu in the top bar. Phones get one bar: Home, Money, Ivo, Cases and Products.
- Home has a first-day screen and a daily screen. The daily list joins the money brief with Collectant cases, offers and revised terms. Case balances and Stackivo invoices are shown separately and never added together, because one job can appear in both.
- Collectant has a four-column board, a case page led by the character, Outcomes and My limits. The character's status and words come from the recorded case (`src/features/deals/story.ts`). Every earlier form, hold and history entry is still there.
- Follow-up messages can be warm, straight or firm in three languages. "Open in WhatsApp" rechecks the case, then opens a filled message. The person picks the chat and presses send.
- Preview locally with `npm run preview:deals`, then open `/home-preview` (`?first=1`, `?clear=1`) or `/deal-preview`. Both use fictional data and return 404 outside development.

Designed but not built, and left out of the screens: a live agent log, automatic work and handoffs between agents, saved tone and per-client settings, message timing limits, reading Gmail replies for these cases, "what moved it" in Outcomes, and logging a WhatsApp message automatically.

Checked: production build with placeholder settings, type check, lint on changed files, design tokens, 457 tests and the offline sample. The screens were viewed with fictional data at 320, 390 and 1440 pixels, in light and dark. Signed-in pages and the live database were not tested.

### Product entry and payment recovery

All 20 catalog workspaces can open after sign-in and membership checks without completing business setup. Product permissions, subscription limits and task prerequisites still apply. The six additional general workspaces are Proposals, Contracts, Welcome Docs, Documents, Portal and Pulse. Invoices, Collections, Compliance and Organizations share a separate layout that supports accountants.

- Collections now directs an existing unpaid balance to Collectant and a new bill to Invoices. An empty invoice list makes no claim about payments received. Collections reads open invoices and pending reports across database pages. A failed lookup surfaces an error.
- A paused balance stays in receivables. A pending payment report prompts bank verification even if reminders are paused. Manual reminder email and WhatsApp preparation check current payment reports, client review flags, reminder holds and membership. Ivo repeats the check at WhatsApp approval. No contact is initiated by opening a workspace.
- Invoice create, edit, delete, cancel, status, duplication and send actions check membership and business setup on the server. Read-only roles have no row or swipe actions in the list. A permitted user can return from the single-screen setup to an invoice, selected client or supported finance task. Compliance asks the owner for the business state if it is missing.
- Local verification passed the production build, type checking, scoped lint, design and environment checks, 449 tests, 370 offline Ivo evaluations and 23 Collectant pilot checks. Signed-out checks covered 35 protected destinations, the public catalog and all 20 product share images. The first-use components were checked with synthetic data at 320, 390, 768, 1024, 1152 and 1440 pixels. This does not verify live sessions or recovery performance.

### Next verification

Use separate owner, member, viewer and accountant sessions in a test environment. Check navigation between products, changing roles with a tab open, partial payments and incoming payment reports between preview and approval. Verify business setup returns to the selected invoice. Check migrations 0121 and 0122 and private workspace isolation before customer trials. No deployment, real outreach, bank activity or hosted model calls took place in this pass.

## 22 December 2026

Collectant is the first product for bringing creators, freelancers, agencies and studios into Stackivo. Success means more money received with less effort spent chasing. The other products give people reasons to stay when they have additional work to do.

### Website and first use

- The homepage now opens with an interactive Collectant case. Visitors can compare a partial payment, a reported transfer and a refusal, review a suggested response and explore three product bundles.
- The public demo at `/demo` replays a fictional ₹35,000 case using the case ledger. A ₹20,000 credit reduces the balance to ₹15,000. A promised date and a missed date both leave it there. Only the final ₹15,000 credit closes it.
- Product pages, account screens and the current single-screen setup carry the chosen workspace or suggested bundle. A visitor must explicitly add products. The earlier multi-screen setup still resumes at its saved step. Ten products now open before business setup. Collectant, Negotiator, Reviewer, Clients, Projects, Meetings, Time, Templates, Questionnaires and Lead Forms share the standalone layout with My products. This still checks sign-in and organization membership. Existing feature gates, including the calendar connection for scheduling, still apply. Other modules retain their existing setup checks. Switching to Collectant during setup leaves the business profile incomplete until the user finishes it.
- A client profile now links to Collectant with the payer selected. Contact restrictions and the client review flag still apply. The invoice action also carries the client through the current business setup screen. Client selection uses the existing organization-scoped queries and looks up a client outside the first 200 results. An unavailable or ambiguous client stops the prefill flow and asks for a new choice. No email, address or invoice amount is carried in the URL.
- The new client form starts with name, optional email, country and state or currency. Expand the details area for billing, tax and reminder settings. Editing a registered client preserves the registration fields even before the operator completes business setup. The same form validation handles create and update.
- The help centre now covers Collectant, offers, bundles, client handoffs and direct payments. The mobile topic picker can jump to the same sections as desktop. The comparison index and five comparison URLs use a five-step worksheet based on the demo ledger. Visitors enter their own observations. No competitor scoring or pricing is implied, and worksheet answers reset on reload.
- The request proxy now preserves a private link through sign-in. On mobile, users can switch between the overview, cases, intake, today’s work and the workspace menu. The preview hides the framework badge so the first navigation item remains accessible.
- Calculator links open the corresponding product. The late-payment calculator starts at zero interest, labels estimates separately and keeps figures on the page. The older payments page redirects to Collectant. Each public product page has its own canonical URL and a generated sharing image based on the product logo, name and description.
- Client portal QR codes show a retry option when generation fails. The QR and web push imports now resolve at build time. No notifications were sent.
- The verification panel now requests a resend through the existing auth provider with validation, request limits and challenge verification. The panel reports provider acceptance or failure. Real delivery still needs a configured environment.
- The dashboard now offers external payment tracking, invoicing and product selection to users without a Stackivo invoice. The existing invoice checklist stays available. Cases return to the original filtered list, and revisions and payment records open in their relevant tool.
- For a clean local first visit, use `/deal-preview?empty=1`. Choose **Track your first payment**, open **Paste invoice or message text**, use **Try sample text**, then **Fill empty fields**. Check the five fields, choose **Invoice** and start tracking. Reload to clear the example.

### What works locally

- Open `/deal-preview` with `npm run preview:deals`. The offline build is `out/Stackivo_Deals.html`. Both use fictional cases. Case edits reset on refresh. The sample bundle is stored separately from any signed-in preferences.
- The Collectant overview prioritises review work, including reported transfers, refusals, disputes and missed commitments. It separates open, overdue and received amounts, shows upcoming reviews and reports time spent on follow-ups. A promise never increases cash received. Only recorded credits do. Confirmed deductions are separate.
- An external balance can start from a chat, agency email or invoice. No creator-written contract is required. An unknown due date leaves outreach on hold. Creators control follow-up and confirm credits paid directly to their own bank. Stackivo neither handles funds nor independently verifies bank receipts. Follow-up is manual.
- `/dashboard/collectant`, `/dashboard/negotiator` and `/dashboard/reviewer` share private deal history, existing actor and organization checks, and save confirmation. `/dashboard/deals` remains available for earlier links. Negotiator and Reviewer have focused entry points into the existing pricing and terms tools. Reviewer is a terms comparison tool. No separate legal service is involved.
- Stackivo-issued invoices remain in Collections. Do not add them again as external balances. The two ledgers are separate pending reliable matching and reconciliation.
- `/products` has search, categories and 20 individual product pages. Collectant includes an interactive ₹35,000 example. Each product opens a focused workspace using existing Stackivo authentication. The existing modules still share infrastructure and some creation flows still depend on shared client records.
- `/dashboard/products` lets users select individual shortcuts or suggested sets, restore the default menu and discover related workspaces. Signed-in choices can sync per user and organization once migration `0122_product_shortcuts.sql` is installed. Existing local preferences stay on the device until the user saves or edits them. Revision checks protect newer selections from stale writes. If the database is unavailable on load, the menu indicates browser-only storage. They do not change subscriptions, permissions or data. The next-product suggestion follows the current task. A confirmed offer can move to payment tracking and a settled case can lead into a repeat offer.
- Groq remains the optional, consent-based hosted reply review path. Keep DeepSeek through Isoquant unconfigured until a specific complex task warrants a comparison on synthetic examples. No additional provider receives client content.

### Checks completed

- 442 automated tests and 23 deal pilot checks passed. The migration checks used simulated sessions and a local PostgreSQL fixture. The production build, offline build, type checks, targeted lint, design checks, admin and client environment checks, collection rehearsal and simulation passed. The local production build generated 117 static pages.
- With the preview server running, `node scripts/check-product-routes.mjs` checked 17 private destinations, four public pages, five feature and calculator links, the payments redirect, two social images, the app icon all 20 product pages and sharing images, and 11 help, comparison and feature pages. Database tests checked shortcut isolation across users and organizations, plus conflicting updates.
- Checked the client dialog with an isolated blank profile at 320 pixels. Switching India to the US preserved the entered name and showed USD. Expanded optional fields were accessible. No client was submitted. Three form validation tests and two invoice prefill tests use synthetic data. Three additional questionnaire directory checks passed. Verified the help topic jump, worksheet progress and reset on mobile, and desktop worksheet layout at 1280 pixels.
- At 320 pixels wide the revised calculator displayed ₹35,000 as the unpaid balance for both interest methods. With 12.25% selected for 30 days, the estimates differed while the balance stayed unchanged. Browser checks also verified login and signup destinations for Collectant and the Creator deals bundle.
- Browser checks covered 320, 375, 390, 1280 and 1440 pixel widths across the sample and public pages. Tested a ₹35,000 undated case, missed promise review, bundle persistence and reset, Negotiator navigation, search, the public status example and the sign-in return path. No external messages were sent.
- The new homepage and walkthrough fit 320, 390, 768, 1024 and 1440 pixel viewports. Checked the Creator deals handoff to signup and login, Invoices mobile and desktop links, and an empty workspace through sample intake and queue navigation. Local verification tests used substitute provider responses for accepted requests, blocked requests, rate limits and outages.
- The local configuration check `npm run check:deals -- --require-ai` reports missing app URL, Supabase settings, Groq model and key, approval settings, rate limiting and organization allowlists. The example server uses placeholders. Live sessions, hosted persistence, model output and real recovery performance remain unverified.

### Client documents, bundles and Ivo (24 December 2026)

- The public invoice, invoice PDF and client emails now follow the approved design. The proposal, agreement, booking, enquiry form and portal home pages use its type sizes and columns. Every required invoice field stays.
- PDFs embed a small fallback font for the rupee sign, which previously printed as a superscript 1. `rupee-font.test.ts` guards this.
- `handovers` in `catalog.ts` lists only the product links that work today. Home, All products and the next-product card read the chosen bundle. A client page starts work with that client filled in.
- Ivo has one button in the top bar, plus Home, Help and the cards on detail pages. The repeated list-page buttons are gone.
- Not built: agents passing work to each other automatically, one balance across Collectant cases and Stackivo invoices, the live agent log and the WhatsApp step.
- Not viewed after the restyle: receipt, credit note, timesheet, report and welcome PDFs, the public support page, and anything with a real account.

### Next work

Before release, verify the signed-in client handoff across setup, signature entry and invoicing, including a client outside the recent list. Check reminder holds and workspace switching with distinct accounts. Check legacy legal and commercial copy against the eventual pricing decision before enabling billing.

Live configuration, deployment, external messaging and customer trials remain deferred. The following checks require the later environment and testing stage.

1. Configure a test environment with real sign-in and review the private deal and product shortcut migrations (0121 and 0122) against the target schema. Verify same-user persistence, cross-user isolation, accountant restrictions and invoice overlap handling in signed-in workspaces.
2. Walk through the two waiting users’ cases with consent. Track opening balance, credits at 30 and 90 days, overdue cash, follow-up count, minutes spent and unresolved reasons. Keep refusals in scope. Validate whether the user needs to enter less information and whether the recommendations lead to money received.
3. Prioritise fixes from that evidence. Verify shortcut sync on two devices and validate each tool’s first use before introducing paid packaging.

See [the implementation notes](docs/stackivo-deals-architecture.md) and [product decisions](docs/stackivo-restructure-decisions.md).
