import { canAccessPilot } from "./pilot-access";
import { extractCollectionEvidence, type EvidenceExtractor, type ExtractionResult } from "./evidence-extraction";
import type { ReviewSnapshot } from "./review-queue";

export interface PreviewAccess {
  orgId: string | null;
  role: string | null;
  pilotAllowlist: string | undefined;
  previewAllowlist: string | undefined;
  configuredModel: string | undefined;
  approvedModel: string | undefined;
  providerConfigured: boolean;
  rateLimitConfigured: boolean;
}

/** Manual deployment approval only after model and privacy review. Off by default. */
export function canAccessEvidencePreview(a: PreviewAccess): boolean {
  return a.providerConfigured && a.rateLimitConfigured && Boolean(a.configuredModel && a.approvedModel && a.configuredModel === a.approvedModel) && canAccessPilot(a.orgId, a.role, a.pilotAllowlist) && canAccessPilot(a.orgId, a.role, a.previewAllowlist);
}

export type PreviewInputResult = { ok: true; text: string } | { ok: false; reason: "consent_required" | "invalid_length" | "sensitive_text" };

/** Basic rejection of obvious identifiers, not an anonymisation guarantee. */
export function validatePreviewReply(reply: unknown, confirmed: boolean): PreviewInputResult {
  if (!confirmed) return { ok: false, reason: "consent_required" };
  if (typeof reply !== "string" || !reply.trim() || reply.length > 2000) return { ok: false, reason: "invalid_length" };
  const text = reply.trim();
  // Email/UPI handles, URLs, long account/phone/reference digit strings,
  // and obvious credential labels require removal before external inference.
  if (/@|https?:\/\/|www\.|(?:\d[\s().+-]*){10,}|\b(?:password|passcode|otp|api[ _-]?key|account number|card number|ifsc|utr)\b/i.test(text)) return { ok: false, reason: "sensitive_text" };
  return { ok: true, text };
}

/** A result based on a stale case must not be presented as current. This is
 * not a write lock or an execution credential. */
export function samePreviewSnapshot(before: ReviewSnapshot, after: ReviewSnapshot): boolean {
  return JSON.stringify(before) === JSON.stringify(after);
}

/** Sends only the caller-reviewed latest excerpt and a fixed synthetic ID.
 * No invoice IDs, ledger amounts, workspace IDs, tools or persistent writes. */
export async function previewRedactedReply(reply: unknown, confirmed: boolean, extractor: EvidenceExtractor): Promise<PreviewInputResult & { extraction?: ExtractionResult }> {
  const input = validatePreviewReply(reply, confirmed);
  if (!input.ok) return input;
  const extraction = await extractCollectionEvidence({ messages: [{ id: "reply", speaker: "payer", text: input.text }] }, extractor);
  return { ...input, extraction };
}
