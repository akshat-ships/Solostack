import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { appendCollectantRequest, assertCollectantOperator, replayCollectantJournal, type CollectantScope } from "./collectant-journal";
import { planCollectantResolutionFromJournal } from "./collectant-resolution";
import { replayEvidenceJournal } from "./collectant-evidence-journal";
import { hasCurrentApproval, remainingCash, type CollectantCurrency } from "./collectant-workflow";
import type { ActionKind } from "./case-policy";
import type { CollectantEvent } from "./collectant-command-schema";

const id = z.string().trim().min(1).max(160);
const fingerprint = z.string().regex(/^[0-9a-f]{64}$/);
const instant = z.string().datetime().refine((s) => Number.isFinite(Date.parse(s)));
const common = { caseId: id, requestId: id, expectedCaseRevision: z.number().int().min(1).max(999), expectedEvidenceRevision: z.number().int().min(0).max(1000) };
export const interventionRequestSchema = z.discriminatedUnion("kind", [
  z.object({ ...common, kind: z.literal("approve"), proposalKey: fingerprint, reviewReference: id }).strict(),
  z.object({ ...common, kind: z.literal("complete"), approvalId: fingerprint, actualActionReference: id }).strict(),
]);
export type InterventionRequest = z.infer<typeof interventionRequestSchema>;
export const INTERVENTION_PREFIX = "manual-intervention:";
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

/** Authoritative scoped adapter supplies this snapshot, never a caller or
 * model. Contact reference is opaque; no recipient address or send capability. */
export type InterventionSnapshot = {
  caseHead: number; caseEvents: readonly unknown[]; evidenceHead: number; evidenceEvents: readonly unknown[];
  contact: { organizationId: string; caseId: string; reference: string; version: string; channel: "email" | "phone" | "client_portal"; authorized: boolean; objection: boolean };
  payment: { version: string; remainingMinor: number; currency: CollectantCurrency; reconciliationClear: boolean };
  manualOwnershipClear: boolean;
};
export type InterventionProposal = { organizationId: string; caseId: string; caseRevision: number; evidenceRevision: number; action: ActionKind; title: string; contactReference: string; contactVersion: string; channel: InterventionSnapshot["contact"]["channel"]; paymentVersion: string; amountMinor: number; currency: CollectantCurrency; reviewDay: string; subjectKey: string; proposalKey: string };
export type InterventionApproval = { kind: "approve"; id: string; proposal: InterventionProposal; actorId: string; request: Extract<InterventionRequest, { kind: "approve" }>; approvedAt: string; caseEventRequestId: string; committedCaseRevision: number };
export type InterventionCompletion = { kind: "complete"; id: string; approvalId: string; organizationId: string; caseId: string; actorId: string; request: Extract<InterventionRequest, { kind: "complete" }>; performedAt: string; actualActionReference: string; caseEventRequestId: string; committedCaseRevision: number };
export type InterventionRecord = InterventionApproval | InterventionCompletion;
export type InterventionCommit = { expectedCaseRevision: number; expectedEvidenceRevision: number; record: InterventionRecord; caseEvent: CollectantEvent };
const subjectDigest = (p: Omit<InterventionProposal, "caseRevision" | "subjectKey" | "proposalKey">) => digest([1, p.organizationId, p.caseId, p.evidenceRevision, p.action, p.title, p.contactReference, p.contactVersion, p.channel, p.paymentVersion, p.amountMinor, p.currency, p.reviewDay]);

function loadState(snapshot: InterventionSnapshot, scope: CollectantScope, caseId: string) {
  assertCollectantOperator(scope);
  if (snapshot.caseHead !== snapshot.caseEvents.length) throw new Error("Incomplete intervention case history");
  const loaded = replayCollectantJournal(snapshot.caseEvents, scope.organizationId, caseId);
  replayEvidenceJournal(snapshot.evidenceEvents, scope.organizationId, caseId, loaded.state.revision, snapshot.evidenceHead);
  return loaded;
}

/** Manual work proposal only. No authorization to contact a payer or send. */
export function prepareIntervention(snapshot: InterventionSnapshot, scope: CollectantScope, caseId: string, today: string): InterventionProposal {
  const { state } = loadState(snapshot, scope, caseId);
  const c = snapshot.contact, p = snapshot.payment;
  if (c.organizationId !== scope.organizationId || c.caseId !== caseId || !id.safeParse(c.reference).success || !id.safeParse(c.version).success || !["email", "phone", "client_portal"].includes(c.channel) || !c.authorized || c.objection || !snapshot.manualOwnershipClear) throw new Error("Manual contact route or ownership unavailable");
  if (!p.reconciliationClear || !id.safeParse(p.version).success || p.remainingMinor !== remainingCash(state) || p.currency !== state.intake.currency) throw new Error("Payment reconciliation required before intervention");
  const plan = planCollectantResolutionFromJournal({ organizationId: scope.organizationId, state, today, evidenceEvents: snapshot.evidenceEvents, evidenceHead: snapshot.evidenceHead });
  if (plan.task.kind !== "proposal" || !plan.task.action) throw new Error("No eligible manual intervention; review current restrictions");
  const fields = { organizationId: scope.organizationId, caseId, evidenceRevision: snapshot.evidenceHead, action: plan.task.action, title: plan.task.title, contactReference: c.reference, contactVersion: c.version, channel: c.channel, paymentVersion: p.version, amountMinor: p.remainingMinor, currency: p.currency, reviewDay: today };
  const subjectKey = subjectDigest(fields);
  return { ...fields, caseRevision: state.revision, subjectKey, proposalKey: digest([subjectKey, state.revision]) };
}

const eventId = (scope: CollectantScope, request: InterventionRequest) => INTERVENTION_PREFIX + digest([scope.organizationId, request.caseId, request.requestId]);
const checkHeads = (snapshot: InterventionSnapshot, request: InterventionRequest) => { if (snapshot.caseHead !== request.expectedCaseRevision || snapshot.evidenceHead !== request.expectedEvidenceRevision) throw new Error("Case or evidence changed; review again"); };

export function planInterventionApproval(snapshot: InterventionSnapshot, raw: unknown, scope: CollectantScope, today: string, now: string, authorize: (proposal: InterventionProposal, reviewReference: string) => boolean): InterventionCommit {
  const request = interventionRequestSchema.parse(raw);
  if (request.kind !== "approve") throw new Error("Approval request required");
  checkHeads(snapshot, request); instant.parse(now);
  const proposal = prepareIntervention(snapshot, scope, request.caseId, today);
  if (proposal.proposalKey !== request.proposalKey || !authorize(proposal, request.reviewReference)) throw new Error("Intervention proposal changed or review authority unavailable");
  const caseEventRequestId = eventId(scope, request);
  const result = appendCollectantRequest(snapshot.caseEvents, { kind: "command", caseId: request.caseId, requestId: caseEventRequestId, command: { type: "approve", expectedRevision: snapshot.caseHead, reference: caseEventRequestId } }, scope, today);
  if (!result.appended || result.state.approval?.action !== proposal.action) throw new Error("Intervention approval mismatch");
  const record: InterventionApproval = { kind: "approve", id: digest([caseEventRequestId, proposal.proposalKey]), proposal, actorId: scope.actorId, request, approvedAt: now, caseEventRequestId, committedCaseRevision: result.state.revision };
  return { expectedCaseRevision: snapshot.caseHead, expectedEvidenceRevision: snapshot.evidenceHead, record, caseEvent: result.appended };
}

function assertApprovalLink(snapshot: InterventionSnapshot, scope: CollectantScope, approval: InterventionApproval) {
  const { events } = loadState(snapshot, scope, approval.request.caseId);
  const event = events.find((e) => e.requestId === approval.caseEventRequestId);
  const { subjectKey, proposalKey, caseRevision } = approval.proposal;
  if (subjectKey !== subjectDigest(approval.proposal) || proposalKey !== digest([subjectKey, caseRevision]) || approval.proposal.organizationId !== scope.organizationId || approval.proposal.caseId !== approval.request.caseId || approval.actorId !== scope.actorId || approval.caseEventRequestId !== eventId(scope, approval.request) || approval.id !== digest([approval.caseEventRequestId, approval.proposal.proposalKey]) || approval.request.proposalKey !== approval.proposal.proposalKey || approval.request.expectedCaseRevision !== approval.proposal.caseRevision || approval.request.expectedEvidenceRevision !== approval.proposal.evidenceRevision || approval.committedCaseRevision !== approval.proposal.caseRevision + 1 || !event || event.kind !== "command" || event.command.type !== "approve" || event.actorId !== scope.actorId || event.revision !== approval.committedCaseRevision || event.command.reference !== approval.caseEventRequestId || event.on !== approval.proposal.reviewDay) throw new Error("Incomplete or invalid intervention approval history");
}

/** Record a manual action already performed, never perform it. The repository
 * resolves the actual action record in the transaction, including its real
 * timestamp and exact contact/action scope. The reference is not proof alone. */
export function planInterventionCompletion(snapshot: InterventionSnapshot, raw: unknown, scope: CollectantScope, today: string, now: string, approval: InterventionApproval, resolveActual: (proposal: InterventionProposal, actualReference: string) => { performedAt: string } | null): InterventionCommit {
  const request = interventionRequestSchema.parse(raw);
  if (request.kind !== "complete") throw new Error("Completion request required");
  checkHeads(snapshot, request); instant.parse(now);
  assertApprovalLink(snapshot, scope, approval);
  if (approval.id !== request.approvalId || approval.request.caseId !== request.caseId || approval.committedCaseRevision !== snapshot.caseHead || approval.proposal.evidenceRevision !== snapshot.evidenceHead || approval.proposal.reviewDay !== today) throw new Error("Intervention approval is stale");
  const proposal = prepareIntervention(snapshot, scope, request.caseId, today);
  if (proposal.subjectKey !== approval.proposal.subjectKey) throw new Error("Intervention scope or payment state changed");
  const { state } = loadState(snapshot, scope, request.caseId);
  if (!hasCurrentApproval(state, today) || state.approval?.action !== proposal.action) throw new Error("Current case approval unavailable");
  const actual = resolveActual(proposal, request.actualActionReference);
  if (!actual || !instant.safeParse(actual.performedAt).success || !instant.safeParse(approval.approvedAt).success || Date.parse(actual.performedAt) < Date.parse(approval.approvedAt) || Date.parse(actual.performedAt) > Date.parse(now)) throw new Error("Actual intervention evidence unavailable or out of sequence");
  const caseEventRequestId = eventId(scope, request);
  const result = appendCollectantRequest(snapshot.caseEvents, { kind: "command", caseId: request.caseId, requestId: caseEventRequestId, command: { type: "complete", expectedRevision: snapshot.caseHead, reference: caseEventRequestId } }, scope, today);
  if (!result.appended || result.state.policy.attempts !== state.policy.attempts + 1) throw new Error("Intervention completion mismatch");
  const record: InterventionCompletion = { kind: "complete", id: digest([caseEventRequestId, approval.id]), approvalId: approval.id, organizationId: scope.organizationId, caseId: request.caseId, actorId: scope.actorId, request, performedAt: actual.performedAt, actualActionReference: request.actualActionReference, caseEventRequestId, committedCaseRevision: result.state.revision };
  return { expectedCaseRevision: snapshot.caseHead, expectedEvidenceRevision: snapshot.evidenceHead, record, caseEvent: result.appended };
}

export function recoverInterventionRetry(snapshot: InterventionSnapshot, raw: unknown, scope: CollectantScope, record: InterventionRecord) {
  const request = interventionRequestSchema.parse(raw);
  if (record.actorId !== scope.actorId || record.kind !== request.kind || JSON.stringify(interventionRequestSchema.parse(record.request)) !== JSON.stringify(request)) throw new Error("Intervention request ID already used");
  if (record.kind === "approve") assertApprovalLink(snapshot, scope, record);
  else {
    const { events } = loadState(snapshot, scope, request.caseId);
    const event = events.find((e) => e.requestId === record.caseEventRequestId);
    if (record.organizationId !== scope.organizationId || record.caseId !== request.caseId || record.approvalId !== record.request.approvalId || record.actualActionReference !== record.request.actualActionReference || record.caseEventRequestId !== eventId(scope, request) || record.id !== digest([record.caseEventRequestId, record.approvalId]) || record.committedCaseRevision !== request.expectedCaseRevision + 1 || !event || event.kind !== "command" || event.command.type !== "complete" || event.actorId !== scope.actorId || event.revision !== record.committedCaseRevision || event.command.reference !== record.caseEventRequestId) throw new Error("Incomplete intervention completion history");
  }
  return record;
}
