import { z } from "zod";

const common = {
  invoiceId: z.string().uuid(),
  eventId: z.string().uuid(),
  expectedRevision: z.number().int().min(0).max(999),
  evidenceRef: z.string().trim().min(1).max(500),
};

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
});

/** An operator's manual attestation. No caller-supplied actor/org/cash fields. */
export const collectionEvidenceSchema = z.discriminatedUnion("kind", [
  z.object({ ...common, kind: z.literal("blocker_confirmed"), blocker: z.enum(["unknown", "missing_document", "approval_pending", "cash_shortfall", "agency_dependency", "unresponsive"]) }).strict(),
  z.object({ ...common, kind: z.literal("promise_confirmed"), amount: z.number().finite().positive().max(999999999999.99).refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.001), date }).strict(),
  z.object({ ...common, kind: z.literal("contact_attempted"), action: z.enum(["request_status", "resolve_document", "identify_approver", "request_payment_plan", "clarify_dependency", "follow_up_commitment"]) }).strict(),
  z.object({ ...common, kind: z.literal("contact_verified") }).strict(),
  z.object({ ...common, kind: z.literal("dispute_opened") }).strict(),
  z.object({ ...common, kind: z.literal("dispute_resolved") }).strict(),
  z.object({ ...common, kind: z.literal("paused") }).strict(),
  z.object({ ...common, kind: z.literal("resumed") }).strict(),
]);

export type CollectionEvidenceInput = z.infer<typeof collectionEvidenceSchema>;

export function collectionEvidenceRpcArgs(input: CollectionEvidenceInput) {
  return {
    p_invoice_id: input.invoiceId,
    p_event_id: input.eventId,
    p_expected_revision: input.expectedRevision,
    p_kind: input.kind,
    p_evidence_ref: input.evidenceRef,
    ...(input.kind === "blocker_confirmed" ? { p_blocker: input.blocker } : {}),
    ...(input.kind === "contact_attempted" ? { p_action: input.action } : {}),
    ...(input.kind === "promise_confirmed" ? { p_promise_amount: input.amount, p_promise_date: input.date } : {}),
  };
}
