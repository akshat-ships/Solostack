import "server-only";

import { getCurrentOrganizationId, getCurrentOrgRole } from "@/features/organizations/server-context";
import { canAccessEvidencePreview } from "./evidence-preview-policy";

export async function collectionEvidencePreviewOrganization() {
  const [orgId, role] = await Promise.all([getCurrentOrganizationId(), getCurrentOrgRole()]);
  return canAccessEvidencePreview({
    orgId, role,
    pilotAllowlist: process.env.STACKIVO_COLLECTIONS_PILOT_ORG_IDS,
    previewAllowlist: process.env.STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS,
    configuredModel: process.env.GROQ_MODEL,
    approvedModel: process.env.STACKIVO_COLLECTIONS_AI_APPROVED_MODEL,
    providerConfigured: Boolean(process.env.GROQ_API_KEY),
    rateLimitConfigured: Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN),
  }) ? orgId : null;
}
