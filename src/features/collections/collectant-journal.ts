import { collectantEventSchema, collectantRequestSchema, COLLECTANT_HISTORY_LIMIT, type CollectantEvent } from "./collectant-command-schema";
import { enrollCollectant, transitionCollectant, type CollectantCase } from "./collectant-workflow";

export type CollectantScope = { organizationId: string; actorId: string; role: string };
export type CaseJournal = readonly CollectantEvent[];
export type JournalProjection = { state: CollectantCase; events: CaseJournal };
export type JournalResult = JournalProjection & { appended: CollectantEvent | null; receipt: CollectantEvent; replayed: boolean };

// Upgrade a stream at the first recovery event. Earlier approvals keep their original policy.
function policyFor(previous: CollectantEvent | undefined, type: string) {
  return previous?.policyVersion === 2 || ["history", "refusal", "resolve_refusal", "refer", "referral_update", "decline_referral", "end_referral"].includes(type) ? 2 : 1;
}

export function assertCollectantOperator(scope: CollectantScope) {
  if (!scope.organizationId.trim() || !scope.actorId.trim() || !["owner", "admin", "member"].includes(scope.role)) throw new Error("Collectant case unavailable.");
}

/** Reconstruct from validated event payloads; never trust a stored mutable UI
 * snapshot. Version 1 must remain replay-compatible when policy evolves. */
export function replayCollectantJournal(raw: readonly unknown[], organizationId: string, caseId: string): JournalProjection {
  if (!raw.length || raw.length > COLLECTANT_HISTORY_LIMIT) throw new Error("Incomplete or oversized Collectant history.");
  const events: CollectantEvent[] = [];
  const ids = new Set<string>();
  let state: CollectantCase | null = null;
  for (const [index, item] of raw.entries()) {
    const event = collectantEventSchema.parse(item);
    if (event.policyVersion !== policyFor(events.at(-1), event.kind === "command" ? event.command.type : event.intake.initialRefusal ? "refusal" : "enroll")) throw new Error("Invalid Collectant policy transition.");
    if (event.organizationId !== organizationId || event.caseId !== caseId || event.revision !== index + 1 || ids.has(event.requestId)) throw new Error("Inconsistent Collectant history.");
    if (!state) {
      if (event.kind !== "enroll") throw new Error("Collectant history must start with enrollment.");
      state = enrollCollectant([], caseId, event.intake, event.on);
    } else {
      if (event.kind !== "command") throw new Error("Duplicate Collectant enrollment.");
      state = transitionCollectant(state, event.command, event.on, event.policyVersion === 1);
    }
    if (state.revision !== event.revision) throw new Error("Collectant revision mismatch.");
    ids.add(event.requestId); events.push(event);
  }
  return { state: state!, events };
}

/** Request idempotency is case-scoped. An identical retry by the same actor
 * returns the original event receipt, even after subsequent case changes.
 * Only the caller's authenticated context can supply actor/workspace/date. */
export function appendCollectantRequest(raw: readonly unknown[], rawRequest: unknown, scope: CollectantScope, today: string): JournalResult {
  assertCollectantOperator(scope);
  const request = collectantRequestSchema.parse(rawRequest);
  const prior = raw.length ? replayCollectantJournal(raw, scope.organizationId, request.caseId) : null;
  const existing = prior?.events.find((e) => e.requestId === request.requestId);
  if (existing) {
    const same = existing.actorId === scope.actorId && existing.kind === request.kind && (existing.kind === "enroll" && request.kind === "enroll" ? JSON.stringify(existing.intake) === JSON.stringify(request.intake) : existing.kind === "command" && request.kind === "command" && JSON.stringify(existing.command) === JSON.stringify(request.command));
    if (!same) throw new Error("Request ID already used for a different action.");
    return { ...prior!, appended: null, receipt: existing, replayed: true };
  }
  if (raw.length >= COLLECTANT_HISTORY_LIMIT) throw new Error("Case history requires archival review.");
  if ((request.kind === "enroll") !== !prior) throw new Error("Collectant case unavailable or already enrolled.");
  const common = { schemaVersion: 1, policyVersion: policyFor(prior?.events.at(-1), request.kind === "command" ? request.command.type : request.intake.initialRefusal ? "refusal" : "enroll"), organizationId: scope.organizationId, caseId: request.caseId, requestId: request.requestId, actorId: scope.actorId, on: today, revision: raw.length + 1 } as const;
  const event = collectantEventSchema.parse(request.kind === "enroll" ? { ...common, kind: "enroll", intake: request.intake } : { ...common, kind: "command", command: request.command });
  const state = event.kind === "enroll" ? enrollCollectant([], event.caseId, event.intake, event.on) : transitionCollectant(prior!.state, event.command, event.on);
  return { state, events: [...(prior?.events ?? []), event], appended: event, receipt: event, replayed: false };
}

/** Conservative external reference key. Repository must enforce uniqueness
 * scoped to organization atomically with creation; no fuzzy auto-merge. */
export function collectantSourceKey(c: CollectantCase): string {
  return invoiceSourceKey(c.intake.payer, c.intake.reference);
}

export function invoiceSourceKey(payer: string, reference: string) {
  const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  return JSON.stringify(["external_manual", normalize(payer), normalize(reference)]);
}
