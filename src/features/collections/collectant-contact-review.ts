import "server-only";

import { z } from "zod";
import type { CaseTarget } from "./collectant-dashboard";
import { prepareDraftDecision, readDraft, type DraftReview } from "./collectant-draft";
import { replayEvidenceJournal } from "./collectant-evidence-journal";
import { prepareIntervention } from "./collectant-intervention";
import { assertCollectantOperator, replayCollectantJournal, type CollectantScope } from "./collectant-journal";
import { postgresCollectantRepository, type ReviewRpc } from "./collectant-postgres";
import { planCollectantResolutionFromJournal } from "./collectant-resolution";
import { COLLECTANT_CURRENCIES, remainingCash } from "./collectant-workflow";

const id = z.string().trim().min(1).max(160);
const version = z.number().int().nonnegative();
const sourcesSchema = z.object({
  contact: z.object({ organizationId: id, caseId: id, reference: id, channel: z.literal("email"),
    version: id, authorized: z.boolean(), objection: z.boolean() }).strict(),
  payment: z.object({ organizationId: id, caseId: id, version: id, currency: z.enum(COLLECTANT_CURRENCIES),
    remainingMinor: version, reconciliationClear: z.boolean() }).strict(),
  manualOwnershipClear: z.boolean(), evidenceHead: version, evidenceEvents: z.array(z.unknown()).max(1000),
}).strict();
const snapshotSchema = z.object({ version, sources: sourcesSchema, approvedKey: z.string().nullable(), events: z.array(z.unknown()) }).strict();
const tokenSchema = z.object({ copyVersion: version, sourceVersion: version, proposalKey: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
export type ContactToken = z.infer<typeof tokenSchema>;
export type ContactReview = { issues: string[]; route?: string; token?: ContactToken; approved: boolean };

function validateSources(scope: CollectantScope, target: CaseTarget, raw: unknown) {
  const sources = sourcesSchema.parse(raw);
  for (const row of [sources.contact, sources.payment]) {
    if (row.organizationId !== scope.organizationId || row.caseId !== target.caseId) throw new Error("Source scope mismatch");
  }
  const journal = replayEvidenceJournal(sources.evidenceEvents, scope.organizationId, target.caseId, target.revision, sources.evidenceHead);
  if (journal.events.some(e => e.on > target.day)) throw new Error("Future evidence");
  return sources;
}

function context(scope: CollectantScope, target: CaseTarget) {
  assertCollectantOperator(scope);
  if (target.organizationId !== scope.organizationId || target.actorId !== scope.actorId) throw new Error("Session changed");
  return { org: scope.organizationId, actor: scope.actorId, id: target.caseId, expected: target.revision, day: target.day };
}

// Server integration only. No dashboard action accepts permission or reconciliation data.
export async function publishReviewSources(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget, sourceVersion: number, raw: unknown) {
  const saved = await rpc({ op: "publish_sources", ...context(scope, target), sourceVersion: version.parse(sourceVersion),
    sources: validateSources(scope, target, raw) });
  if (saved !== true) throw new Error("Source records changed");
}

export async function checkContact(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget, draft: DraftReview): Promise<ContactReview> {
  if (!draft.approved) throw new Error("Approve the wording first");
  return inspectContact(rpc, scope, target, draft, "contact_check");
}

export async function previewCombined(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget, draft: DraftReview) {
  if (draft.approved) throw new Error("Wording already approved");
  return inspectContact(rpc, scope, target, draft, "preview_combined");
}

async function inspectContact(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget,
  draft: Pick<DraftReview, "version" | "key">, op: "contact_check" | "preview_combined"): Promise<ContactReview> {
  const raw = await rpc({ op, ...context(scope, target), copyVersion: draft.version, key: draft.key });
  if (raw === null) return { approved: false, issues: ["Current email permission, payment reconciliation and evidence records are required."] };
  const { sources, events, version: sourceVersion, approvedKey } = snapshotSchema.parse(raw);
  const { contact, payment, manualOwnershipClear } = validateSources(scope, target, sources);
  const { state } = replayCollectantJournal(events, scope.organizationId, target.caseId);
  if (state.revision !== target.revision) throw new Error("Case changed");
  const plan = planCollectantResolutionFromJournal({ state, organizationId: scope.organizationId, today: target.day,
    evidenceEvents: sources.evidenceEvents, evidenceHead: sources.evidenceHead });
  const issues = plan.reviewer.issues.map(issue => issue.detail);
  if (!contact.authorized || contact.objection) issues.push("Email permission is missing or the contact has objected.");
  if (!payment.reconciliationClear || payment.remainingMinor !== remainingCash(state) || payment.currency !== state.intake.currency)
    issues.push("Reconcile the current amount and currency against payment records.");
  if (!manualOwnershipClear) issues.push("Check who owns follow-up to prevent duplicate reminders.");
  if (!issues.length && plan.task.kind !== "proposal") issues.push(plan.task.title);
  if (issues.length) return { issues, approved: false };
  const proposal = prepareIntervention({ ...sources, caseEvents: events, caseHead: state.revision }, scope, state.id, target.day);
  return { issues, route: contact.reference, approved: approvedKey === proposal.proposalKey,
    token: { copyVersion: draft.version, sourceVersion, proposalKey: proposal.proposalKey } };
}

export async function approveContact(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget, day: string, raw: unknown) {
  const ctx = context(scope, target);
  if (day !== target.day) throw new Error("Review expired");
  const token = tokenSchema.parse(raw);
  const history = await postgresCollectantRepository(rpc).read(scope, target.caseId);
  if (history.headRevision !== target.revision || history.events.length !== target.revision) throw new Error("Case changed");
  const { state } = replayCollectantJournal(history.events, scope.organizationId, target.caseId);
  const draft = await readDraft(rpc, scope, state, day);
  if (!draft?.approved || draft.version !== token.copyVersion) throw new Error("Wording changed");
  const check = await checkContact(rpc, scope, target, draft);
  if (!check.token || check.token.sourceVersion !== token.sourceVersion || check.token.proposalKey !== token.proposalKey)
    throw new Error("Review required");
  if (await rpc({ op: "contact_review", ...ctx, key: draft.key, ...token }) !== true) throw new Error("Review changed");
}

export async function approveCombined(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget,
  day: string, raw: unknown, preview: ContactToken) {
  const token = tokenSchema.parse(preview);
  const decision = await prepareDraftDecision(rpc, scope, target, day, raw);
  if (!decision.approved || decision.version !== token.copyVersion) throw new Error("Wording changed");
  const check = await inspectContact(rpc, scope, target, decision, "preview_combined");
  if (!check.token || check.token.sourceVersion !== token.sourceVersion || check.token.proposalKey !== token.proposalKey)
    throw new Error("Review required");
  if (await rpc({ op: "approve_combined", ...decision, ...token }) !== true) throw new Error("Review changed");
}
