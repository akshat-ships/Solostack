import { z } from "zod";
import { COLLECTANT_CURRENCIES } from "./collectant-workflow";

const id = z.string().trim().min(1).max(160);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => { const d = new Date(`${s}T00:00:00Z`); return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s; });
const fact = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("obligor"), payer: id }).strict(),
  z.object({ kind: z.literal("agreement"), reference: id }).strict(),
  z.object({ kind: z.literal("delivery"), status: z.enum(["delivered", "accepted", "contested", "unknown"]) }).strict(),
  z.object({ kind: z.literal("due_date"), date }).strict(),
  z.object({ kind: z.literal("collectible_cash"), amountMinor: z.number().int().min(0).max(100_000_000_000), currency: z.enum(COLLECTANT_CURRENCIES) }).strict(),
  z.object({ kind: z.literal("document_requirement"), reference: id, status: z.enum(["requested", "provided", "acknowledged"]) }).strict(),
  z.object({ kind: z.literal("agency_dependency"), status: z.enum(["reported_pending", "reported_released", "unknown"]) }).strict(),
  z.object({ kind: z.literal("reported_refusal") }).strict(),
  z.object({ kind: z.literal("dispute") }).strict(),
  z.object({ kind: z.literal("contact_objection") }).strict(),
  z.object({ kind: z.literal("reported_blocker"), blocker: z.enum(["missing_document", "approval_pending", "cash_shortfall", "agency_dependency"]) }).strict(),
  z.object({ kind: z.literal("reported_promise"), amountText: z.string().max(100).nullable(), dateText: z.string().max(100).nullable() }).strict(),
  z.object({ kind: z.literal("reported_payment"), amountText: z.string().max(100).nullable(), dateText: z.string().max(100).nullable() }).strict(),
]);
export const reviewerEvidenceSchema = z.object({ id, organizationId: id, caseId: id, recordedAtRevision: z.number().int().positive(), sourceReference: id, sourceKind: z.enum(["agreement", "invoice", "delivery_record", "payer_reply", "operator_review"]), reviewState: z.enum(["candidate", "operator_reviewed"]), fact }).strict().refine((e) => !["reported_blocker", "reported_promise", "reported_payment", "reported_refusal"].includes(e.fact.kind) || (e.reviewState === "candidate" && e.sourceKind === "payer_reply"), "Extracted reports remain candidates");
export type ReviewerEvidence = z.infer<typeof reviewerEvidenceSchema>;
const contextSchema = z.object({ organizationId: id, caseId: id, revision: z.number().int().positive(), path: z.enum(["collect", "recover", "coordinate"]), payer: id, dueDate: date, currency: z.enum(COLLECTANT_CURRENCIES), remainingMinor: z.number().int().min(0).max(100_000_000_000), missingDocument: z.boolean() }).strict();
export type ReviewerContext = z.infer<typeof contextSchema>;
export type ReviewerIssue = { code: string; severity: "hold" | "review"; detail: string; evidenceIds: string[] };
const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/** Read-only assessment of scoped, structured evidence supplied by a trusted
 * adapter. Operator review is not independent verification or legal judgment.
 * Candidate (including model-extracted) facts never satisfy required evidence. */
export function assessReviewer(rawContext: unknown, rawEvidence: unknown) {
  const context = contextSchema.parse(rawContext);
  const evidence = z.array(reviewerEvidenceSchema).max(200).parse(rawEvidence);
  if (new Set(evidence.map((e) => e.id)).size !== evidence.length || evidence.some((e) => e.organizationId !== context.organizationId || e.caseId !== context.caseId || e.recordedAtRevision > context.revision)) throw new Error("Invalid reviewer evidence scope, identity or revision");
  const issues: ReviewerIssue[] = [];
  const reviewed = evidence.filter((e) => e.reviewState === "operator_reviewed");
  const add = (code: string, severity: ReviewerIssue["severity"], detail: string, rows: ReviewerEvidence[] = []) => issues.push({ code, severity, detail, evidenceIds: rows.map((e) => e.id).sort() });
  const rowsOf = (kind: ReviewerEvidence["fact"]["kind"]) => reviewed.filter((e) => e.fact.kind === kind);
  const obligors = rowsOf("obligor");
  if (!obligors.some((e) => ["agreement", "invoice", "operator_review"].includes(e.sourceKind))) add("missing_obligor", "hold", "Confirm the actual contracting payer from relevant evidence.");
  const conflictingPayers = obligors.filter((e) => e.fact.kind === "obligor" && normalize(e.fact.payer) !== normalize(context.payer));
  if (conflictingPayers.length) add("obligor_conflict", "hold", "Reviewed evidence identifies a different payer; reconcile the obligation before any contact.", conflictingPayers);
  if (context.path === "recover") {
    if (!rowsOf("agreement").some((e) => e.sourceKind === "agreement" || e.sourceKind === "operator_review")) add("missing_agreement", "hold", "Review the agreement or other evidence of the payment terms.");
    const delivery = rowsOf("delivery");
    if (!delivery.some((e) => e.fact.kind === "delivery" && (e.fact.status === "delivered" || e.fact.status === "accepted") && ["delivery_record", "operator_review"].includes(e.sourceKind))) add("missing_delivery", "hold", "Identify evidence of delivered or accepted work.", delivery);
  }
  const contested = rowsOf("delivery").filter((e) => e.fact.kind === "delivery" && e.fact.status === "contested");
  if (contested.length) add("delivery_contested", "hold", "Delivery is contested; review the facts rather than infer acceptance.", contested);
  const mismatchedDate = rowsOf("due_date").filter((e) => e.fact.kind === "due_date" && e.fact.date !== context.dueDate);
  if (mismatchedDate.length) add("due_date_conflict", "hold", "Documented due date differs from the recorded due date.", mismatchedDate);
  const mismatchedCash = rowsOf("collectible_cash").filter((e) => e.fact.kind === "collectible_cash" && (e.fact.currency !== context.currency || e.fact.amountMinor !== context.remainingMinor));
  if (mismatchedCash.length) add("balance_conflict", "hold", "Reviewed collectible cash differs from the current case; reconcile amount and currency.", mismatchedCash);
  const refusals = evidence.filter(e => e.fact.kind === "reported_refusal");
  if (refusals.length) add("refusal_reported", "hold", "Check the payer’s statement and the amount refused before considering contact.", refusals);
  const objections = evidence.filter((e) => e.fact.kind === "contact_objection" || e.fact.kind === "dispute");
  if (objections.length) add("restriction_reported", "hold", "A dispute or contact objection requires human review; do not propose further contact.", objections);
  const paymentReports = evidence.filter((e) => e.fact.kind === "reported_payment");
  if (paymentReports.length) add("payment_reported", "hold", "The payer reports payment. Review actual receipt evidence with Verifier before further contact; a report is not cash.", paymentReports);
  if (context.missingDocument) {
    const documents = rowsOf("document_requirement");
    const requested = documents.filter((e) => e.fact.kind === "document_requirement" && e.fact.status === "requested");
    const unacknowledged = requested.filter((e) => {
      const f = e.fact;
      return f.kind === "document_requirement" && !documents.some((d) => d.fact.kind === "document_requirement" && d.fact.status === "acknowledged" && d.recordedAtRevision > e.recordedAtRevision && normalize(d.fact.reference) === normalize(f.reference));
    });
    if (!requested.length || unacknowledged.length) add("document_unresolved", "review", "Identify the specific document and record acknowledgment from an appropriate party.", unacknowledged);
  }
  const agencyClaims = rowsOf("agency_dependency");
  if (context.path === "coordinate" && !agencyClaims.some((e) => e.fact.kind === "agency_dependency" && e.fact.status !== "unknown")) add("agency_dependency_unknown", "review", "Confirm the contracted obligor and reported agency finance dependency.", agencyClaims);
  const candidates = evidence.filter((e) => e.reviewState === "candidate");
  if (candidates.length) add("unreviewed_candidates", "review", "Review the extracted or reported facts before using them as evidence.", candidates);
  return { caseId: context.caseId, revision: context.revision, status: issues.some((i) => i.severity === "hold") ? "hold" as const : issues.length ? "needs_review" as const : "references_reviewed" as const, issues, reviewedEvidenceIds: reviewed.map((e) => e.id).sort(), upstreamClaimEvidenceIds: agencyClaims.map((e) => e.id).sort(), upstreamIsCreditorCash: false as const, independentlyVerified: false as const, executionAuthorized: false as const };
}
