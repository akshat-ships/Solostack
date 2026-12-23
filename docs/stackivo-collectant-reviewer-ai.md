# Reviewer AI — supervised conversation candidate integration

Date: 6 December 2026. The specialist assessment lab now includes an optional AI conversation analysis control using Stackivo's existing Groq structured extraction provider. No new provider dependency or model-specific orchestration framework is required. The AI path remains disabled by default.

## Implementation

| Module | Role |
|---|---|
| `collectant-reviewer-ai.ts` | Fixed fictional sample selection, existing grounded extraction validator, deterministic conversion to candidate-only Reviewer evidence with exact quotes |
| `collectant-reviewer-ai-server.ts` | Workspace/operator allowlists, exact approved model, configured provider and rate-limiter checks |
| `collectant-reviewer-ai-actions.ts` | Authenticated server action, explicit sample consent, durable rate limit, approved-model-only call, post-call workspace authorization check |
| `collectant-reviewer-ai-preview.tsx` | Sample selection, consent, result quotes and explicit candidate attachment to session-only specialist lab |
| `collectant-reviewer.ts`, `collectant-resolution.ts` | Reported blocker/promise/payment are not reviewed facts; reported payment creates an internal review hold, routed to Verifier if no other evidence hold takes precedence |

The model receives a fixed synthetic message ID and pre-authored fictional latest payer reply. No case ID, user/workspace information, case balance, ledger, bank data, raw document or arbitrary user text is sent. No model tools are registered. The existing native pilot's redacted reply path is unchanged and remains independently gated. This new route cannot accept arbitrary uploaded conversation input; the sample ID is checked on the server against the fixed set. Consent is checked before inference. The existing 12 previews/operator/hour and 60/workspace/hour shared durable limits prevent unbounded use; absence of the limiter blocks the call. No model fallback is allowed.

## Candidate semantics

The extraction schema requires an exact substring quote from the latest payer reply; specific amount/date text must be present inside the quote. The mapper revalidates source and output before attachment. Relative dates and amounts remain literal strings; no normalization into case cash or confirmed commitment. A reported upstream payment is not creditor cash. Claims of payment direct attention to payment evidence; neither a claim nor an allocation proposal records a receipt. Disputes and contact objections hold proposed communication pending review. Candidate IDs are stable per fictional sample/type; repeat attachments do not duplicate rows. Results are evaluated in the lab only, separate from the version-1 journal and existing manual controls.

Provider unavailability, abstention, malformed/ungrounded output or mismatching sample IDs cannot attach evidence. A valid quote is not proof of semantic correctness: the model may misclassify an actual literal quote. This is why exact-model qualification, negative-case benchmark, human confirmation and held-out transcript review remain required. Marking an extracted report as reviewed is disallowed by the candidate schema; future promotion needs a separate authorized reviewed fact, evidence reference and revision.

## Configuration and qualification

The operator preview requires the existing `STACKIVO_COLLECTANT_PREVIEW_ORG_IDS` set plus `STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS`, a server-only configured `GROQ_API_KEY`, explicit `GROQ_MODEL` exactly matching `STACKIVO_COLLECTIONS_AI_APPROVED_MODEL`, and configured Upstash durable rate limiting. No native pilot enrollment or migration is required for the fictional sample lab. Do not set the approved-model flag merely because a key exists.

Use the established synthetic evaluation (`npm run eval:collections`, explicitly opted in with `STACKIVO_COLLECTIONS_SYNTHETIC_MODEL_EVAL=1` and existing required server environment). Its fixtures and thresholds are documented in [collections plan](stackivo-collections-plan.md); runtime uses the same extraction prompt and approved-model-only provider path. Run only with the explicitly authorized model and credential, then assess errors, privacy and separate consented held-out data before approval. No live Groq benchmark or provider calls were performed during this implementation; mock/injected tests validate behavior, not model accuracy.

Once the gate is approved and configured, open Collections → Try Collectant → Specialist assessment → AI conversation analysis. Select a fictional sample, confirm consent, analyze it and inspect the quoted candidates. Click **Add candidates to assessment** to evaluate their advisory effect. No case balance, approval, ledger or communication is modified. Leaving the lab resets session evidence, including quotes.

## Next engineering increment

The [evidence review/supersession lifecycle](stackivo-collectant-evidence-lifecycle.md) now has an application-level journal and internal service contract. Next design receipt allocation transaction and supervised intervention receipts, with actual persistence and production integration still gated by database validation. Do not treat AI output or a lab match as authorization to contact any payer.
