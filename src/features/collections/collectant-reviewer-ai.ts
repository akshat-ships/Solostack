import { COLLECTION_EVIDENCE_FIXTURES } from "./evidence-fixtures";
import { extractCollectionEvidence, validateExtraction, type EvidenceExtractor, type ExtractedCandidate, type ExtractionResult } from "./evidence-extraction";
import { canAccessEvidencePreview, validatePreviewReply, type PreviewAccess } from "./evidence-preview-policy";
import { sampleEvidence } from "./collectant-specialist-demo";
import type { CollectantCase } from "./collectant-workflow";
import type { ReviewerEvidence } from "./collectant-reviewer";

/** Fixed fictional inputs only: no customer text, identifiers or case fields
 * can be included in a hosted inference request from the specialist lab. */
export const REVIEWER_AI_SAMPLES = COLLECTION_EVIDENCE_FIXTURES.filter((f) => f.conversation.messages.length === 1 && f.conversation.messages[0]?.speaker === "payer").map((f) => ({ id: f.id, text: f.conversation.messages[0]!.text }));
export type ReviewerAiResult = { ok: false; message: string } | { ok: true; sampleId: string; extraction: ExtractionResult };

export function canAccessReviewerAi(a: PreviewAccess) { return canAccessEvidencePreview(a); }
function conversation(sampleId: string) {
  const sample = REVIEWER_AI_SAMPLES.find((s) => s.id === sampleId);
  return sample ? { messages: [{ id: "reply", speaker: "payer" as const, text: sample.text }] } : null;
}
export async function extractReviewerSample(sampleId: unknown, consent: boolean, extractor: EvidenceExtractor): Promise<ReviewerAiResult> {
  if (!consent || typeof sampleId !== "string") return { ok: false, message: "Confirm permission to send the fictional excerpt to the model provider." };
  const input = conversation(sampleId);
  if (!input || !validatePreviewReply(input.messages[0]!.text, true).ok) return { ok: false, message: "Choose an approved fictional sample." };
  return { ok: true, sampleId, extraction: await extractCollectionEvidence(input, extractor) };
}

function asFact(c: ExtractedCandidate): ReviewerEvidence["fact"] {
  switch (c.kind) {
    case "blocker_reported": return { kind: "reported_blocker", blocker: c.blocker };
    case "promise_candidate": return { kind: "reported_promise", amountText: c.amountText, dateText: c.dateText };
    case "payment_claim": return { kind: "reported_payment", amountText: c.amountText, dateText: c.dateText };
    case "refusal_reported": return { kind: "reported_refusal" };
    case "dispute_reported": return { kind: "dispute" };
    case "contact_objection": return { kind: "contact_objection" };
  }
}

/** Map validated model results to candidate-only rows in the fictional lab.
 * Revalidate against the exact selected source; never interpret relative dates,
 * turn a quoted amount into money or confirm a workflow event. */
export function reviewerSampleCandidates(state: CollectantCase, sampleId: string, extraction: unknown) {
  const input = conversation(sampleId);
  if (!input) throw new Error("Unknown fictional sample.");
  const checked = validateExtraction(input, extraction);
  if (checked.status !== "candidates") return [];
  return checked.candidates.map((c) => {
    const suffix = c.kind === "blocker_reported" ? `${c.kind}-${c.blocker}` : c.kind;
    const reference = `DEMO-AI-${sampleId}-${c.sourceId}-${suffix}`;
    return { evidence: sampleEvidence(state, reference, reference, "payer_reply", "candidate", asFact(c)), quote: c.quote, sourceId: c.sourceId };
  });
}
