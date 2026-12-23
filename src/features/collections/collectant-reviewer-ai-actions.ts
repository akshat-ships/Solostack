"use server";

import { generateStructuredJson } from "@/features/ai-workflows/groq";
import { getServerSupabase } from "@/lib/supabase/server";
import { collectionPreviewLimit } from "@/lib/rate-limit";
import { extractReviewerSample, REVIEWER_AI_SAMPLES, type ReviewerAiResult } from "./collectant-reviewer-ai";
import { reviewerAiOrganization } from "./collectant-reviewer-ai-server";

/** Explicit sample-only model call. No case identity, text input, persistence,
 * financial authority or communication capability is accepted. */
export async function previewReviewerSample(_previous: ReviewerAiResult | null, form: FormData): Promise<ReviewerAiResult> {
  const sampleId = form.get("sampleId");
  if (form.get("confirm") !== "yes" || typeof sampleId !== "string" || !REVIEWER_AI_SAMPLES.some((s) => s.id === sampleId)) return { ok: false, message: "Choose a fictional sample and confirm permission to analyze it." };
  try {
    const org = await reviewerAiOrganization();
    if (!org) return { ok: false, message: "Reviewer AI preview is unavailable." };
    const db = await getServerSupabase();
    const { data: { user }, error } = await db.auth.getUser();
    if (error || !user) return { ok: false, message: "Reviewer AI preview is unavailable." };
    const limit = await collectionPreviewLimit(user.id, org);
    if (!limit.ok) return { ok: false, message: limit.message };
    const result = await extractReviewerSample(sampleId, true, (messages) => generateStructuredJson({ messages, maxTokens: 1200, temperature: 0, operation: "collection_evidence_preview", allowModelFallback: false }));
    if (await reviewerAiOrganization() !== org) return { ok: false, message: "Workspace access changed. Refresh and try again." };
    return result;
  } catch { return { ok: false, message: "Reviewer AI is unavailable. Manual assessment remains available." }; }
}
