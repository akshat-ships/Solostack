"use server";

import { generateStructuredJson } from "@/features/ai-workflows/groq";
import { getServerSupabase } from "@/lib/supabase/server";
import { collectionPreviewLimit } from "@/lib/rate-limit";
import { loadCollectionCaseDecision } from "./case-server";
import { collectionEvidencePreviewOrganization } from "./evidence-preview-server";
import { previewRedactedReply, samePreviewSnapshot, validatePreviewReply } from "./evidence-preview-policy";
import type { ExtractionResult } from "./evidence-extraction";

type PreviewResponse = { ok: false; message: string } | { ok: true; extraction: ExtractionResult; revision: number };
const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** Explicit redacted reply preview only. No persistence or communication. */
export async function previewPilotEvidence(_previous: PreviewResponse | null, form: FormData): Promise<PreviewResponse> {
  const invoiceId = form.get("invoiceId");
  const revision = form.get("revision");
  const confirmed = form.get("confirm") === "yes";
  const orgId = await collectionEvidencePreviewOrganization();
  if (!orgId || !uuid(invoiceId) || typeof revision !== "string" || !/^\d+$/.test(revision) || Number(revision) < 1) return { ok: false, message: "AI evidence preview is unavailable." };
  const input = validatePreviewReply(form.get("reply"), confirmed);
  if (!input.ok) return { ok: false, message: input.reason === "consent_required" ? "Confirm redaction and permission to send the excerpt to the configured model provider." : input.reason === "sensitive_text" ? "Remove contact details, links, identifiers, credentials and payment references before previewing." : "Enter a redacted reply of up to 2,000 characters." };
  try {
    const db = await getServerSupabase();
    const { data: { user }, error } = await db.auth.getUser();
    if (error || !user) return { ok: false, message: "AI evidence preview is unavailable." };
    const before = await loadCollectionCaseDecision(invoiceId);
    if (!before || before.snapshot.organizationId !== orgId || before.revision !== Number(revision) || before.decision.kind === "closed") return { ok: false, message: "Collection case changed. Refresh and try again." };
    const limit = await collectionPreviewLimit(user.id, orgId);
    if (!limit.ok) return { ok: false, message: limit.message };
    // Never pass the invoice, workspace, user, balance or case history to the provider.
    const result = await previewRedactedReply(input.text, true, (messages) => generateStructuredJson({ messages, maxTokens: 1200, temperature: 0, operation: "collection_evidence_preview", allowModelFallback: false }));
    const after = await loadCollectionCaseDecision(invoiceId);
    if (!after || after.decision.kind === "closed" || !samePreviewSnapshot(before.snapshot, after.snapshot) || await collectionEvidencePreviewOrganization() !== orgId) return { ok: false, message: "Collection case changed. Refresh and preview again." };
    if (!result.ok || !result.extraction) return { ok: false, message: "Could not preview this reply." };
    return { ok: true, extraction: result.extraction, revision: before.revision };
  } catch { return { ok: false, message: "AI evidence preview is unavailable. You can still record evidence manually." }; }
}
