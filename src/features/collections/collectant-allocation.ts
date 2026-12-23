import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { assessVerifier, type VerifierCase, type VerifierCredit, type VerifierClaim, type VerifierAllocation } from "./collectant-verifier";
import { assessReviewer } from "./collectant-reviewer";
import { replayEvidenceJournal } from "./collectant-evidence-journal";
import { appendCollectantRequest, assertCollectantOperator, replayCollectantJournal, type CollectantScope } from "./collectant-journal";
import { collectionPath, remainingCash, type CollectantCurrency } from "./collectant-workflow";
import type { CollectantEvent } from "./collectant-command-schema";

const id = z.string().trim().min(1).max(160);
export const allocationRequestSchema = z.object({ caseId: id, requestId: id, expectedCaseRevision: z.number().int().min(1).max(999), expectedEvidenceRevision: z.number().int().min(0).max(1000), proposalKey: z.string().regex(/^[0-9a-f]{64}$/), reviewReference: id }).strict();
export type AllocationRequest = z.infer<typeof allocationRequestSchema>;
export const ALLOCATION_PREFIX = "bank-allocation:";
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

/** Trusted adapter snapshot, read under the same transaction as both heads.
 * Complete registry includes previous native/manual allocations and reversals.
 * Never accept this object from a browser or model. */
export type AllocationSnapshot = {
  caseHead: number; caseEvents: readonly unknown[];
  evidenceHead: number; evidenceEvents: readonly unknown[];
  verification: { targetCase: VerifierCase; otherCases: VerifierCase[]; claim: VerifierClaim | null; credits: VerifierCredit[]; existingAllocations: VerifierAllocation[] };
  sourceVersions: Readonly<Record<string, { sourceReference: string; version: string }>>;
  completeAllocationRegistry: boolean;
  manualReceiptsReconciled: boolean;
};
export type AllocationProposal = {
  proposalKey: string; organizationId: string; caseId: string; caseRevision: number; evidenceRevision: number;
  creditId: string; accountId: string; transferReference: string; sourceReference: string; sourceVersion: string;
  amountMinor: number; currency: CollectantCurrency; remainingBeforeMinor: number; remainingAfterMinor: number; claimId: string | null;
  postedAt: string; reviewDay: string; receiptReference: string;
};
export type AllocationReceipt = AllocationProposal & { request: AllocationRequest; actorId: string; caseEventRequestId: string; committedCaseRevision: number; provenance: "reviewed_bank_allocation" };
export type AllocationCommit = { expectedCaseRevision: number; expectedEvidenceRevision: number; receipt: AllocationReceipt; caseEvent: CollectantEvent; allocation: VerifierAllocation };

function readCase(snapshot: AllocationSnapshot, scope: CollectantScope, caseId: string) {
  assertCollectantOperator(scope);
  if (snapshot.caseHead !== snapshot.caseEvents.length) throw new Error("Incomplete allocation case history");
  const { state, events } = replayCollectantJournal(snapshot.caseEvents, scope.organizationId, caseId);
  const evidence = replayEvidenceJournal(snapshot.evidenceEvents, scope.organizationId, caseId, state.revision, snapshot.evidenceHead);
  return { state, events, evidence };
}

/** Computes a proposed allocation, never cash. The fingerprint binds the exact
 * review subject; it is not an authorization token. */
export function prepareAllocation(snapshot: AllocationSnapshot, scope: CollectantScope, caseId: string, today: string, now: string): AllocationProposal {
  const { state, evidence } = readCase(snapshot, scope, caseId);
  if (!snapshot.completeAllocationRegistry || !snapshot.manualReceiptsReconciled) throw new Error("Allocation registry or prior receipt reconciliation is incomplete");
  if (state.closed || remainingCash(state) <= 0) throw new Error("Case has no eligible remaining balance");
  const target = snapshot.verification.targetCase;
  if (target.organizationId !== scope.organizationId || target.caseId !== state.id || target.revision !== state.revision || target.currency !== state.intake.currency || target.invoiceReference !== state.intake.reference || target.remainingMinor !== remainingCash(state)) throw new Error("Stale or inconsistent allocation snapshot");
  const review = assessReviewer({ organizationId: scope.organizationId, caseId, revision: state.revision, path: collectionPath(state), payer: state.intake.payer, dueDate: state.intake.dueDate, currency: state.intake.currency, remainingMinor: remainingCash(state), missingDocument: state.policy.blocker === "missing_document" }, evidence.activeEvidence);
  if (review.issues.some((i) => i.severity === "hold" && !["payment_reported", "restriction_reported"].includes(i.code))) throw new Error("Resolve evidence conflicts before allocation");
  const match = assessVerifier({ ...snapshot.verification, asOf: now });
  if (match.status !== "match_proposed") throw new Error(`Allocation requires review: ${match.reason}`);
  const credit = snapshot.verification.credits.find((c) => c.creditId === match.creditId)!;
  const source = snapshot.sourceVersions[credit.creditId];
  if (!source?.sourceReference?.trim() || !source.version?.trim()) throw new Error("Authoritative receipt source version unavailable");
  const receiptReference = ALLOCATION_PREFIX + digest([scope.organizationId, match.accountId, match.transferReference]);
  // Also refuse a directly matching legacy operator-entered transfer reference.
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  if (state.receipts.some((r) => [norm(receiptReference), norm(match.transferReference)].includes(norm(r.reference)))) throw new Error("Transfer already appears in case receipt history");
  const fields = { organizationId: scope.organizationId, caseId, caseRevision: state.revision, evidenceRevision: evidence.revision, creditId: match.creditId, accountId: match.accountId, transferReference: match.transferReference, sourceReference: source.sourceReference, sourceVersion: source.version, amountMinor: match.amountMinor, currency: match.currency, remainingBeforeMinor: remainingCash(state), remainingAfterMinor: match.remainingAfterMinor, claimId: match.claimId, postedAt: credit.postedAt, reviewDay: today, receiptReference };
  return { ...fields, proposalKey: digest([1, fields, target.payerId, target.invoiceReference, target.enrolledAt, snapshot.verification.claim?.amountMinor ?? null, snapshot.verification.claim?.transferReference ?? null]) };
}

/** Fresh transaction plan. A trusted repository independently authorizes the
 * actual bank source, allocation completeness, operator and review reference.
 * Case event and allocation record must commit atomically or neither does. */
export function planAllocationCommit(snapshot: AllocationSnapshot, raw: unknown, scope: CollectantScope, today: string, now: string, authorize: (proposal: AllocationProposal, reviewReference: string) => boolean): AllocationCommit {
  const request = allocationRequestSchema.parse(raw);
  if (request.expectedCaseRevision !== snapshot.caseHead || request.expectedEvidenceRevision !== snapshot.evidenceHead) throw new Error("Case or evidence changed; review the payment again");
  const proposal = prepareAllocation(snapshot, scope, request.caseId, today, now);
  if (proposal.proposalKey !== request.proposalKey) throw new Error("Payment proposal changed; review again");
  if (!authorize(proposal, request.reviewReference)) throw new Error("Bank receipt source or operator review unavailable");
  const caseEventRequestId = ALLOCATION_PREFIX + digest([scope.organizationId, request.caseId, request.requestId]);
  const appended = appendCollectantRequest(snapshot.caseEvents, { kind: "command", caseId: request.caseId, requestId: caseEventRequestId, command: { type: "receipt", expectedRevision: snapshot.caseHead, reference: proposal.receiptReference, amountMinor: proposal.amountMinor, currency: proposal.currency } }, scope, today);
  if (!appended.appended || remainingCash(appended.state) !== proposal.remainingAfterMinor) throw new Error("Allocation receipt changed or already exists");
  const receipt: AllocationReceipt = { ...proposal, request, actorId: scope.actorId, caseEventRequestId, committedCaseRevision: appended.state.revision, provenance: "reviewed_bank_allocation" };
  return { expectedCaseRevision: snapshot.caseHead, expectedEvidenceRevision: snapshot.evidenceHead, receipt, caseEvent: appended.appended, allocation: { organizationId: scope.organizationId, accountId: proposal.accountId, transferReference: proposal.transferReference, caseId: request.caseId, amountMinor: proposal.amountMinor, currency: proposal.currency } };
}

/** Recover an exact committed retry, never reconstruct a missing allocation
 * from an unlinked manual receipt. The adapter loads receipt by scoped request. */
export function recoverAllocationRetry(snapshot: AllocationSnapshot, raw: unknown, scope: CollectantScope, receipt: AllocationReceipt) {
  const request = allocationRequestSchema.parse(raw);
  const { events } = readCase(snapshot, scope, request.caseId);
  if (receipt.organizationId !== scope.organizationId || receipt.caseId !== request.caseId || receipt.actorId !== scope.actorId || JSON.stringify(allocationRequestSchema.parse(receipt.request)) !== JSON.stringify(request) || receipt.proposalKey !== request.proposalKey) throw new Error("Allocation request ID already used");
  const event = events.find((e) => e.requestId === receipt.caseEventRequestId);
  const allocations = snapshot.verification.existingAllocations.filter((a) => a.organizationId === scope.organizationId && a.accountId === receipt.accountId && a.transferReference === receipt.transferReference);
  if (!snapshot.completeAllocationRegistry || receipt.caseRevision !== request.expectedCaseRevision || receipt.evidenceRevision !== request.expectedEvidenceRevision || receipt.committedCaseRevision !== receipt.caseRevision + 1 || receipt.caseEventRequestId !== ALLOCATION_PREFIX + digest([scope.organizationId, request.caseId, request.requestId]) || receipt.receiptReference !== ALLOCATION_PREFIX + digest([scope.organizationId, receipt.accountId, receipt.transferReference]) || !event || event.kind !== "command" || event.command.type !== "receipt" || event.actorId !== receipt.actorId || event.revision !== receipt.committedCaseRevision || event.command.reference !== receipt.receiptReference || event.command.amountMinor !== receipt.amountMinor || event.command.currency !== receipt.currency || allocations.length !== 1 || allocations[0]!.caseId !== request.caseId || allocations[0]!.amountMinor !== receipt.amountMinor || allocations[0]!.currency !== receipt.currency) throw new Error("Incomplete committed allocation history");
  return receipt;
}
