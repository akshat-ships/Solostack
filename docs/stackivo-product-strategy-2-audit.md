# Stackivo 2.0 — product and architecture audit

**Audit and approved direction · 6 December 2026 · Based on repository HEAD `494f251` and founder-reported discovery.**

This is an architectural/product audit, not a production security certification or a claim of live customer outcomes. The collection implementation and pilot gates remain intact. No pricing, subscription changes, rebrand, migrations or production rollout are authorised by this document.

## 1. Product thesis

Stackivo is one business operating system with multiple problem-led entry points. Acquire a customer by resolving an urgent operational problem; expand only when another product naturally improves that customer's outcome. Keep the full workspace available to users who want it, and let people use only an individual agent or product without migrating their entire business. Collectant is the first acquisition hypothesis, not a replacement for the core product.

The founder reports approximately 112 prospects with personally stated problems, concentrated around unpaid dues, ghosting and agencies delaying creator payments. Counts overlap and the sample is self-selected; this supports urgency, not market prevalence, willingness to switch or proof of collection effectiveness. The repository's September discovery guide (`marketing/research/freelancer-discovery-2026-09-14.md`) is explicitly research preparation, not completed interviews. Real redacted case timelines and payer-side interviews remain missing from the project audit.

### Four concepts that must stay separate

| Concept | Definition | Examples |
|---|---|---|
| Product | Customer-facing, independently usable workflow with a clear job | Invoices, Contracts, Proposals, Collectant |
| Capability | Reusable domain function or permission; may support several products | Create invoice, inspect overdue receivable, reconcile a cleared transaction |
| Agent | Bounded outcome-oriented workflow using evidence, policy, tools and human review where needed | Collectant, Reviewer, Verifier |
| Bundle | Named set of product access/activation and included capabilities; not a new data store | Get Paid, Win Work, Complete OS |

Services are a separate fulfilment mode: assisted collections or a consented professional handoff, not a software promise to recover all money. Do not make a separate product for every internal agent role. A reviewer or verifier may first be a capability inside Collectant; promote it commercially only when independent demand and an independently useful workflow are demonstrated.

## 2. Existing product inventory

The audit inspected repository directories and representative implementations rather than performing a live, exhaustive browser test. "Implemented" below means code and relevant routes exist, not that production configuration or adoption has been verified.

| Domain / customer job | Evidence in repository | Proposed disposition |
|---|---|---|
| Clients and organisations | `features/clients/`, `features/organizations/`, org membership and role migrations 0098–0102 | Shared foundation; lightweight payer representation for Collectant |
| Proposals and contracts | `features/proposals/`, `features/contracts/`, public token routes, conversion actions, milestone schedules | Reusable standalone products; natural prevention expansion from Collectant |
| Invoicing and payment | `features/invoices/`, `features/payments/`, `create-service.ts`, settlement and payment ledger, public invoices, receipts, recurring invoices | Preserve canonical native ledger; enable independent invoicing entry |
| Collections and reconciliation | `features/collections/ageing.ts`, bank matching, claim workflows, reminders, case policy/replay, pilot outcome and cohort reporting | First flagship product; prototype is supervised, not an autonomous collector |
| Compliance | `features/compliance/`, GST/TDS/MSME snapshots and credit notes | Useful supporting evidence and review; do not make compliance the primary solution to deliberate non-payment |
| Project delivery/client portal | `features/projects/`, `features/portals/`, portal project/invoice/proposal relationships, file versions and feedback | Keep workflow; selective expansion for delivery/approval bottlenecks |
| Lead forms, questionnaires, welcome docs, templates, meetings, scheduling, time | corresponding `features/` and dashboard routes | Retain; independently package only after job-level demand is validated |
| Analytics | `features/pulse/`, dashboard and money brief, collection outcome reporting | Shared reporting plus product-specific success measures |
| Ivo and automation | `features/ai-workflows/`, `features/automation/`, prepared actions, tool registry, action attempt receipts, cron queue | Reuse shared tool/policy/runtime interfaces; don't duplicate the assistant or launch unbounded agents |
| Auth, billing, admin, notifications, support, storage | corresponding `features/`, root `README.md`, Supabase migrations | Shared platform, not duplicated per product |

### What Collectant actually has today

Native overdue-invoice enrolment, append-only evidence, deterministic blocker-specific decisions, promise tracking, claim/dispute and pause checks, non-executable review receipts, allowlisted pilot UI, prospective cash and retained cohort reports, and opt-in gated AI evidence preview. `stackivo-collections-plan.md` and `stackivo-collections-pilot-protocol.md` describe these gates. Unit and build validation exists; live migrations, authenticated pilot QA, actual model evaluation and real collection outcomes require independent confirmation. Existing reminders are not coordinated with Collectant case ownership; there is no autonomous contact, verified dedicated payer contact workflow, or live recovery partner.

## 3. Architectural gaps and priorities

| Finding | Concrete repository evidence | Impact on vision | Priority |
|---|---|---|---|
| Entry is workspace-first | Marketing hero uses early-access/community or dashboard CTA; `requireOnboarded()` redirects unfinished users; `saveQuickSetup()` gathers legal/business/GST setup and redirects to `/dashboard` | An overdue-invoice user must navigate a general OS before seeing value | P0 |
| Collectant is native-invoice-dependent | `0117_collection_cases.sql` makes invoice_id the primary/foreign key; `0119` validates an existing Stackivo ledger; `pilot-server.ts` loads only native invoices | Customer already using another invoicing tool cannot bring an overdue receivable directly | P0 |
| Acquisition intent is lost | Auth has local `next` support but onboarding completion hardcodes dashboard redirect | Can't measure or reliably resume a product-specific journey through signup/onboarding | P0 |
| Permissions and commerce are entangled with legacy tiers | `subscription/plans.ts` fixed Free/Pro/Business and monotonic comparison; `types.ts` module keys omit collections/proposals; `product-mode.ts` hardcodes early access true; `paywalls.ts` bypasses checks | Can't express non-monotonic bundles or individual capability grants consistently | P1 (before commercial launch, not before discovery) |
| Workspace plan and usage scope differ | `organizations/subscription.ts` and `workspace_subscription()` use owner's subscription; `subscription/server.ts` mixes user lifetime and workspace resource usage | Must define product access per workspace and explicit metering ownership before individual offers | P1 |
| Navigation is persona-, not intent-shaped | `constants/navigation.ts` groups routes by persona with hidden items still accessible by URL | Good reusable starting point; activation-aware sidebar alone is not an authorization boundary | P1 |
| Agent tools are mature but coupled | `ai-workflows/tool-registry.ts` enumerates approval/financial/external risks; `automation/executor.ts` depends on Ivo domain operations and session-scoped runs | Reuse policy conventions but extract narrow authorized domain interfaces; don't let one specialist get every Ivo tool | P1 |
| External source integration is incomplete | Bank statement import exists; invoice creation is native via `createInvoiceAsService`; org API key/webhook management exists but no verified generic receivables ingestion API was found in inspected routes | Manual external intake first; actual connector auth, scope, provenance, sync and dedupe later | P0 manual / P2 connectors |
| Communication state is fragmented | `invoices/reminders/run.ts`, email transport (including Gmail send-as), Ivo approvals and Collectant pilot events | Must coordinate ownership, contact verification, channel permission, duplicate prevention and payment checks before any collection message execution | P0 safety gate |
| Agent value is not independently proven | Synthetic model harness and supervised pilot protocol; not a completed live trial | Don't launch as guaranteed recovery or expand agent count before actual outcomes | P0 evidence gate |

### Architecture risk to audit before exposing independent products

Service-role paths such as `invoices/create-service.ts` rely on trusted caller context; the inspected client lookup is not itself an explicit workspace filter. Do not expose internal service functions directly as a public standalone API. Verify every service boundary scopes actor, active workspace, related records and capability before privileged operations. Existing early-access bypasses are commercial conveniences, not a substitute for tenant, role, consent or execution controls. Audit generated actions, cron jobs, public sharing and financial mutations as new entry paths are added. This is a defensive release requirement, not a claim of an exploited vulnerability.

## 4. Target modular architecture (recommended)

Keep the existing Next.js/Supabase repository as a modular monolith initially. Separate commercial product definitions and activation from domain implementation; avoid duplicating auth, payments, organisations or storage. There is no evidence today that microservice/repository splitting would solve the acquisition gap.

1. **Platform:** authentication, active workspace, membership/RLS, audit, notifications, files and connections.
2. **Domain capabilities:** clients/payers, receivables and settlement, native invoices, agreements/proposals, projects, approved delivery, evidence and outcome measurement. Each capability has typed inputs/outputs and server-enforced scope.
3. **Specialist workflow layer:** deterministic case policy, evidence intake, model adapters for bounded extraction/drafts, explicit review, audited permitted actions and verification. Ivo can route users to specialists, but specialists must work without the Ivo chat UI.
4. **Products:** independent entry routes, activation, focused home and minimal navigation; compose capability interfaces, not copied business logic.
5. **Catalogue and bundles:** stable product IDs and capability grants; bundles declare product/capability composition and later map to billing SKUs. Keep early-access entitlements and subscription history compatible.

Proposed stable IDs (internal only): `collectant`, `invoices`, `contracts`, `proposals`, `portal`, `projects`, `workspace`. Reviewer and Verifier stay provisional until scoped and validated. Maintain one canonical record for a native invoice or settlement. Product activation/preferences control presentation, entitlement controls commercial access, membership/role controls data access, safety gates control whether an individual action is permissible, and usage/rate limits control resource consumption. A product being activated must not bypass any of the other layers.

### External receivables: key architecture decision

| Option | Tradeoff |
|---|---|
| Force native invoice creation | Easiest code path but defeats standalone acquisition; risk of reissuing/duplicating records |
| Put imported documents in native invoice tables as if issued by Stackivo | Reuses existing case FKs but risks invoice numbering, tax, delivery and settlement semantics; avoid unless explicit imported-record semantics are fully designed and proven |
| Introduce source-neutral receivable boundary and adapters | Preserves native invoices; supports manual external intake and later connectors without forcing migration; requires additive case identity evolution |

Recommendation: **third option, implemented in thin steps.** First specify a receivable observation contract with workspace, payer identity/reference, source, source-key, immutable document reference, currency, original/current amount, due date, verified ledger/claim state and provenance. Native adapter reads the existing canonical invoice/ledger. External manual adapter records only an authorized receivable reference and independently confirmed current amount/payment evidence; never creates a tax invoice, advances invoice counters, calls invoice delivery, or writes automatically into native books. Use a stable idempotent source key and explicit reconciliation review for duplicates/conflicts. Preserve unknowns and pending evidence. Do not infer a cleared payment from a message.

Collection case identity will need a non-native-specific ID with source reference. Add a compatible path and migrate existing cases/review receipts/baselines transactionally only after designing foreign keys, RLS, deletion/retention and source mapping. Retain existing native workflow as an adapter; run parity tests and reversible rollout before changing existing foreign-key paths. Do not create a second ledger for native invoices. External settlements need authoritative source reconciliation or a separately labelled manual attestation; no duplicate accounting. No schema rewrite in the audit phase.

## 5. Collectant: first independent acquisition journey

**Initial audience hypothesis:** Indian creators, freelancers and small agencies with an outstanding commercial receivable and evidence of completed/agreed work. Start with users having a real overdue invoice, not merely interest in invoicing. No promise of forceful collection or guaranteed payment.

1. Problem landing: "Client payment overdue?" Present exactly what the supervised product can do and its limits. Offer a redacted eligibility/next-step preview; no public upload of sensitive contracts before auth/consent. Use one login and workspace.
2. Preserve acquisition intent through safe signup and minimal onboarding. Collect identity/workspace and minimum information for this product; defer tax/business profile fields until they are needed for issuing native invoices. Preserve existing onboarding for legacy/full-workspace users.
3. Bring an existing receivable: choose an existing Stackivo invoice, or add an external invoice/reference via explicit manual intake. Review scope, debtor identity, due date, currency, collectible balance and evidence; resolve disputes or uncertainty first. Do not ask user to issue the existing invoice again.
4. First useful outcome: a case-specific next intervention that removes a plausible blocker, identifies missing data or routes to safe escalation. Record evidence and permit supervised human actions only. A payment claim triggers verification, not collection demand.
5. Observe verified/ledger-recorded outcomes and owner effort. Stop repeated chasing and allow pause/withdrawal. If payer is unwilling/insolvent, transparently state limitations and offer consented specialist handoff where feasible.
6. Contextual expansion, not compulsory upsell: offer invoices for future work when user wants native issuance/payment links; contracts/proposals when scope/payment terms are the blocker; client portal if approval evidence is missing; verifier when a payment claim needs reconciliation. The customer retains independent Collectant value without adopting these products.

Activation metric: first eligible case with an accurate reviewed blocker and next intervention (time to value). Value metrics: original collectible amount, mature observed cash, comparison-vs-usual-work uplift, freelancer minutes saved, complaints and failures, and user-reported usefulness. Expansion metrics: relevant capability adoption and repeat use, not number of modules pushed. Keep currency and denominator integrity; no causal or public recovery claims until the supervised pilot supports them.

## 6. Problem-solving agent and service hypotheses

| Candidate | Job / observed pain | Minimum useful workflow | Evidence / decision |
|---|---|---|---|
| Collectant | Unpaid invoices, commitments/agency hold-ups | Intake → blocker → reviewed intervention → verified outcome / handoff | Strongest founder-reported pain; build/validate first |
| Verifier | A payer claims payment or bank entries don't match | Match receivable vs authorized provider/bank evidence; human resolve ambiguity | Existing bank matching/claims/ledger can power a role inside Collectant first; standalone demand unknown |
| Reviewer | Unclear payment terms, delivery acceptance and contractual obligations | Identify missing/ambiguous terms with source references and human review | Existing agreements/compliance; investigate actual failure modes before productising; no legal assurance |
| Approval coordinator | Work accepted informally or stuck with approver | Document acceptance, identify procedural blocker and next owner | Existing portal/projects; validate payer-side workflow before investment |
| Managed collections/recovery service | Creditor has exhausted appropriate communication | Authorised human case review, negotiated settlement or professional referral | Operational feasibility/partner and legal review required; no unconsented outreach or guarantee |

Do not treat an LLM, chatbot, template, reminder cadence, or legal notice as an agent's moat. The defensible hypothesis is the validated closed loop from evidence to intervention to verified outcome, with integrated history and low friction. Seek permission for privacy-preserving per-workspace performance measurement; no shared payer blacklist or cross-tenant personal-data learning without a separate privacy and governance decision.

## 7. Commercial composition (no pricing decisions)

| Candidate bundle | Core value | Product composition hypothesis |
|---|---|---|
| Collectant only | Resolve an existing payment problem | Collectant + minimal payer, evidence, receivable, review and settlement-verification capabilities |
| Get Paid | Prevent future late payment and improve collection | Collectant + Invoices + relevant contractual workflow; verifier as a capability |
| Win Work | Move from proposal to agreed engagement | Proposals + Contracts + optional onboarding |
| Agency Operations | Coordinate multi-client delivery and receivables | Clients + Projects + Portal + Invoices + Collectant |
| Complete OS | Unified operating workflow | Existing product suite and appropriate agent capabilities |

No bundle makes the customer turn on unrelated modules. Individual products may be activated independently; internal dependencies can be hidden as platform capabilities. Activation does not automatically purchase anything. Later catalogue grant resolution should preserve current Free/Pro/Business entitlements while allowing independent or bundle grants, with explicit scope, expiry and usage metrics. Paid features, existing billing records and existing users must remain compatible. Order of work: capability catalogue contract first, shadow evaluation against legacy plans and routes second, entitlement changes only with approved commercial decisions. Do not change prices or global early-access behavior yet.

## 8. Execution roadmap with exit criteria

| Phase | Work | Exit criterion |
|---|---|---|
| A — current audit and decisions | Confirm placement, first segment, standalone definition, source strategy, service boundary and approved product catalogue | Founder approves decisions; no code migration yet |
| B — customer evidence and workflow spec | 10–15 consenting creditors, 15–30 cases and payer-side interviews; compare workflows; define native vs external intake and prototype intent journey | Documented source timelines, consent and intervention hypotheses; validate how outsiders bring records |
| C — standalone Collectant MVP | Safe auth return intent, minimal profile, focused entry, source-neutral native adapter and manual external intake; compatible case identity migration behind gate | An external-invoicing user can reach first useful case without issuing a duplicate invoice; native parity, RLS, rollback, dedupe, evidence and baseline tests pass |
| D — actual problem resolution | Complete model evaluation, pilot human review, payer-side blocker resolution, receipt verification, measured cash/effort; investigate funding/protection and recovery partnerships separately | Mature outcomes + safety metrics from pilot; no public efficacy claim without adequate evidence |
| E — product composability | Catalogue, activation, backward-compatible capability grants, selected product-focused nav; shadow entitlement verification | Direct routes/actions agree on permissions, legacy users unaffected; user can enable/disable products without data loss |
| F — curated expansion products | Contextual invoices/contracts/proposals, validate Verifier/Reviewer as independent jobs, controlled bundles | Demonstrated demand and observable expansion value; only then decide packaging/pricing and launch |

Phases B and feasibility work on existing native pilot can run together with the low-risk design/specification portion of C. Do not block customer research on catalogue work. No unattended collection execution, model-enabled pilot, recovery service or commercial rollout until its individual gates are met. Do not add features just to fill a bundle.

## 9. Founder-approved decisions

1. **Primary audience:** creators and small agencies/freelancers with existing overdue commercial invoices in India. Do not broaden the first pilot to every service business yet.
2. **Standalone meaning:** one Stackivo login/workspace, independently useful product flows, user chooses more products later. Not multiple disconnected apps or repositories.
3. **Bring-your-own invoice:** support external receivables at acquisition, initially manual reference/amount/evidence, not full accounting migration. Native-only pilot remains useful for validation while we specify this source adapter.
4. **Agent boundary:** Collectant first; Verifier and Reviewer internally bounded supporting capabilities before we establish independent acquisition demand. Ivo is optional orchestration, not a compulsory chat UI.
5. **Services:** human-assisted pilot/recovery coordination only with explicit permission; investigate external partner eligibility and operations before commercial service or guarantee.
6. **Commercial timing:** make architecture capable of modular grants; leave pricing, discounts, subscription changes and existing early-access policy unchanged until outcome evidence exists.

All six decisions were approved by the founder on 6 December 2026. The next planning checkpoint is the problem and agent portfolio, followed by individual product specifications (starting with Collectant), onboarding return-state design, source-neutral receivable and case-ID migration contract, capability/risk matrix, validation scenarios and a sequenced engineering backlog. The existing collections implementation is evidence of progress, not a reason to build blindly beyond the next customer outcome. See [decision log](stackivo-restructure-decisions.md) and [problem and agent discovery](stackivo-problem-agent-discovery.md).
