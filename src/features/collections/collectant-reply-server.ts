import "server-only";

import { generateStructuredJson } from "@/features/ai-workflows/groq";
import { collectionPreviewLimit } from "@/lib/rate-limit";
import { istDateOf } from "@/features/compliance/msme/claim";
import { collectantScope, serverCollectant } from "./collectant-server";
import type { CaseTarget } from "./collectant-dashboard";
import { interpretReply, type ReplyPreview } from "./collectant-reply";
import { canAccessEvidencePreview } from "./evidence-preview-policy";

export function replyEnabled(orgId: string, role: string) {
  return canAccessEvidencePreview({ orgId, role, pilotAllowlist: process.env.STACKIVO_COLLECTANT_SERVER_ORG_IDS,
    previewAllowlist: process.env.STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS, configuredModel: process.env.GROQ_MODEL,
    approvedModel: process.env.STACKIVO_COLLECTIONS_AI_APPROVED_MODEL, providerConfigured: Boolean(process.env.GROQ_API_KEY),
    rateLimitConfigured: Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) });
}

export async function previewDashboardReply(target: CaseTarget, reply: unknown, consent: unknown): Promise<ReplyPreview> {
  try {
    return await interpretReply(target, reply, consent, async () => {
      const scope = await collectantScope();
      if (scope.organizationId !== target.organizationId || scope.actorId !== target.actorId ||
          !replyEnabled(scope.organizationId, scope.role)) return null;
      const projection = await serverCollectant.getCase(target.caseId);
      return projection && { state: projection.state, scope, day: istDateOf() };
    }, async () => (await collectionPreviewLimit(target.actorId, target.organizationId)).ok,
    messages => generateStructuredJson({ messages, maxTokens: 1200, temperature: 0,
      operation: "collection_evidence_preview", allowModelFallback: false }));
  } catch {
    return { ok: false, message: "AI preview is unavailable. Record the reply manually." };
  }
}
