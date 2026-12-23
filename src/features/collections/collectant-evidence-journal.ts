import { z } from "zod";
import { reviewerEvidenceSchema, type ReviewerEvidence } from "./collectant-reviewer";
import { assertCollectantOperator, type CollectantScope } from "./collectant-journal";

const id = z.string().trim().min(1).max(160);
const revision = z.number().int().min(1).max(1000);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => { const d = new Date(`${s}T00:00:00Z`); return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s; });
const reviewReference = z.string().trim().min(1).max(500);
const commandSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("register"), evidence: reviewerEvidenceSchema }).strict(),
  z.object({ kind: z.literal("confirm"), evidenceId: id, reviewReference }).strict(),
  z.object({ kind: z.literal("reject"), evidenceId: id, reviewReference }).strict(),
  z.object({ kind: z.literal("supersede"), evidenceId: id, replacementId: id, reviewReference }).strict(),
]);
export const evidenceJournalRequestSchema = z.object({ caseId: id, requestId: id, expectedEvidenceRevision: z.number().int().min(0).max(999), expectedCaseRevision: revision, command: commandSchema }).strict();
const eventSchema = z.object({ version: z.literal(1), organizationId: id, caseId: id, actorId: id, requestId: id, evidenceRevision: revision, caseRevision: revision, on: day, command: commandSchema }).strict();
export type EvidenceJournalRequest = z.infer<typeof evidenceJournalRequestSchema>;
export type EvidenceJournalEvent = z.infer<typeof eventSchema>;
export type EvidenceDisposition = "active" | "rejected" | "superseded";
export type EvidenceRecord = { evidence: ReviewerEvidence; disposition: EvidenceDisposition; reviewedBy: string | null; reviewedAtRevision: number | null; reviewReference: string | null; replacementId: string | null };
export type EvidenceJournalProjection = { revision: number; records: readonly EvidenceRecord[]; activeEvidence: readonly ReviewerEvidence[]; events: readonly EvidenceJournalEvent[] };

// Restrictions cannot disappear through ordinary candidate rejection or a
// replacement document. Dispute/receipt and contact-authority resolution need
// their separately reviewed domain workflows; no contact bypass in this slice.
function protectedHold(e: ReviewerEvidence) {
  return e.fact.kind === "reported_refusal" || e.fact.kind === "contact_objection" || e.fact.kind === "dispute" || e.fact.kind === "reported_payment" || (e.fact.kind === "delivery" && e.fact.status === "contested");
}
function sameFactSlot(a: ReviewerEvidence, b: ReviewerEvidence) {
  if (a.fact.kind !== b.fact.kind) return false;
  if (a.fact.kind === "document_requirement" && b.fact.kind === "document_requirement") return a.fact.reference === b.fact.reference && a.fact.status === b.fact.status;
  return true;
}

/** Rebuild active evidence from immutable recorded events, independently of
 * case journal version 1. The caller supplies an authoritative case head. */
export function replayEvidenceJournal(raw: readonly unknown[], organizationId: string, caseId: string, caseHead: number, evidenceHead: number): EvidenceJournalProjection {
  if (!Number.isSafeInteger(evidenceHead) || evidenceHead < 0 || evidenceHead !== raw.length || raw.length > 1000 || !revision.safeParse(caseHead).success) throw new Error("Incomplete evidence history");
  const records = new Map<string, EvidenceRecord>(); const events: EvidenceJournalEvent[] = []; const requests = new Set<string>(); const sourceFacts = new Set<string>();
  for (const [index, item] of raw.entries()) {
    const e = eventSchema.parse(item), previous = events.at(-1);
    if (e.organizationId !== organizationId || e.caseId !== caseId || e.evidenceRevision !== index + 1 || e.caseRevision > caseHead || requests.has(e.requestId) || (previous && (e.caseRevision < previous.caseRevision || e.on < previous.on))) throw new Error("Inconsistent evidence history");
    const cmd = e.command;
    if (cmd.kind === "register") {
      const row = cmd.evidence;
      const sourceFact = JSON.stringify([row.sourceKind, row.sourceReference, row.fact]);
      if (row.organizationId !== organizationId || row.caseId !== caseId || row.recordedAtRevision !== e.caseRevision || records.has(row.id) || sourceFacts.has(sourceFact)) throw new Error("Invalid or duplicate evidence registration");
      records.set(row.id, { evidence: row, disposition: "active", reviewedBy: row.reviewState === "operator_reviewed" ? e.actorId : null, reviewedAtRevision: row.reviewState === "operator_reviewed" ? e.evidenceRevision : null, reviewReference: row.reviewState === "operator_reviewed" ? row.sourceReference : null, replacementId: null });
      sourceFacts.add(sourceFact);
    } else {
      const record = records.get(cmd.evidenceId);
      if (!record || record.disposition !== "active") throw new Error("Evidence is unavailable or no longer active");
      const meta = { reviewedBy: e.actorId, reviewedAtRevision: e.evidenceRevision, reviewReference: cmd.reviewReference };
      if (cmd.kind === "confirm") {
        if (record.evidence.reviewState !== "candidate") throw new Error("Only a candidate can be confirmed");
        // Reported AI facts cannot be promoted through a state toggle. The
        // existing schema enforces that; create a separate reviewed fact.
        const promoted = reviewerEvidenceSchema.parse({ ...record.evidence, reviewState: "operator_reviewed" });
        records.set(cmd.evidenceId, { ...record, ...meta, evidence: promoted });
      } else if (cmd.kind === "reject") {
        if (record.evidence.reviewState !== "candidate" || protectedHold(record.evidence)) throw new Error("This evidence requires a separate resolution workflow");
        records.set(cmd.evidenceId, { ...record, ...meta, disposition: "rejected" });
      } else {
        const replacement = records.get(cmd.replacementId);
        if (protectedHold(record.evidence) || !replacement || replacement.disposition !== "active" || replacement.evidence.reviewState !== "operator_reviewed" || replacement.evidence.recordedAtRevision <= record.evidence.recordedAtRevision || replacement.evidence.id === record.evidence.id || !sameFactSlot(record.evidence, replacement.evidence)) throw new Error("Invalid or restricted evidence supersession");
        records.set(cmd.evidenceId, { ...record, ...meta, disposition: "superseded", replacementId: cmd.replacementId });
      }
    }
    events.push(e); requests.add(e.requestId);
  }
  const all = [...records.values()];
  const activeEvidence = all.filter((r) => r.disposition === "active").map((r) => r.evidence);
  if (activeEvidence.length > 200) throw new Error("Active evidence requires archival review");
  return { revision: evidenceHead, records: all, activeEvidence, events };
}

/** Pure append proposal; production adapter must lock/CAS both case and
 * evidence heads, resolve evidence references, and derive scope server-side. */
export function appendEvidenceJournal(raw: readonly unknown[], requestInput: unknown, scope: CollectantScope, today: string, caseHead: number, evidenceHead: number) {
  assertCollectantOperator(scope);
  const request = evidenceJournalRequestSchema.parse(requestInput);
  const before = replayEvidenceJournal(raw, scope.organizationId, request.caseId, caseHead, evidenceHead);
  const retry = before.events.find((e) => e.requestId === request.requestId);
  if (retry) {
    if (retry.actorId !== scope.actorId || retry.evidenceRevision !== request.expectedEvidenceRevision + 1 || retry.caseRevision !== request.expectedCaseRevision || JSON.stringify(retry.command) !== JSON.stringify(request.command)) throw new Error("Evidence request ID already used");
    return { ...before, appended: null, receipt: retry, replayed: true };
  }
  if (request.expectedCaseRevision !== caseHead || request.expectedEvidenceRevision !== evidenceHead) throw new Error("Case or evidence changed. Review the latest state first.");
  const event = eventSchema.parse({ version: 1, organizationId: scope.organizationId, caseId: request.caseId, actorId: scope.actorId, requestId: request.requestId, evidenceRevision: evidenceHead + 1, caseRevision: caseHead, on: today, command: request.command });
  return { ...replayEvidenceJournal([...before.events, event], scope.organizationId, request.caseId, caseHead, evidenceHead + 1), appended: event, receipt: event, replayed: false };
}
