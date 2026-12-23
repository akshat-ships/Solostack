import "server-only";
import { z } from "zod";
import { generateStructuredJson } from "@/features/ai-workflows/groq";
import { canAccessEvidencePreview } from "../collections/evidence-preview-policy";
import { interpretReply, type ReplyPreview } from "../collections/collectant-reply";
import { replay } from "./model";
import { matchesScope, type DealDb, type Scope } from "./repository";
import { consistentCandidates } from "./reply-context";
import type { ReviewRequest } from "./reply";

type Services = {
  identity: () => Promise<Scope | null>;
  role: () => Promise<string | null>;
  database: () => Promise<DealDb>;
  today: () => string;
  limit: (actor: string, org: string) => Promise<boolean>;
};

export function approvedReviewRole(scope: Scope, role: string | null) {
  // Both server adapters call requireServerEnv. Keep the hosted toggle off
  // if their shared configuration cannot be loaded. All row reads use the
  // signed-in client regardless of provider configuration.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || !process.env.GROQ_MODEL?.trim()) return null;
  return canAccessEvidencePreview({
    orgId: scope.organization_id,
    role,
    pilotAllowlist: process.env.STACKIVO_DEALS_AI_ORG_IDS,
    previewAllowlist: process.env.STACKIVO_COLLECTIONS_AI_PREVIEW_ORG_IDS,
    configuredModel: process.env.GROQ_MODEL,
    approvedModel: process.env.STACKIVO_COLLECTIONS_AI_APPROVED_MODEL,
    providerConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
    rateLimitConfigured: Boolean(
      process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim(),
    ),
  })
    ? role
    : null;
}

const requestSchema = z
  .object({
    id: z.string().uuid(),
    entries: z.number().int().positive().max(300),
    revision: z.number().int().positive(),
    day: z.string().date(),
    excerpt: z.string().max(380).trim().min(1),
    consent: z.literal(true),
  })
  .strict();

// Re-read the deal revision on both sides of inference. Never attach workspace,
// deal, source or payment fields to the provider's synthetic reply message.
export async function reviewPrivateReply(
  scope: Scope,
  raw: ReviewRequest,
  services: Services,
): Promise<ReplyPreview> {
  const unavailable = {
    ok: false,
    message: "AI review is unavailable. You can still check this reply locally.",
  } as const;
  try {
    const input = requestSchema.safeParse(raw);
    if (!input.success) return unavailable;
    const { id, entries, revision, day, excerpt, consent } = input.data;
    const { actor_id: actorId, organization_id: organizationId } = scope;
    const result = await interpretReply(
      { actorId, organizationId, caseId: id, revision, day },
      excerpt,
      consent,
      async () => {
        const current = await services.identity();
        if (!matchesScope(scope, current) || day !== services.today()) return null;
        const role = approvedReviewRole(current, await services.role());
        if (!role) return null;
        const { data, error } = await (
          await services.database()
        )
          .from("deal_records")
          .select("entries")
          .match({ ...current, id, revision: entries })
          .single();
        if (error || !data || data.entries.length !== entries) return null;
        // Private reminders can change the journal length without advancing
        // Collectant's revision. The database read checks both dimensions.
        const record = replay({ id, entries: data.entries });
        if (record.entries[entries - 1].on > day) return null;
        const state = record.recovery;
        return state ? { scope: { actorId, organizationId, role }, state, day: services.today() } : null;
      },
      () => services.limit(actorId, organizationId),
      (messages) =>
        generateStructuredJson({
          messages,
          maxTokens: 1200,
          temperature: 0,
          operation: "collection_evidence_preview",
          allowModelFallback: false,
        }),
    );
    if (!result.ok) return result;
    const candidates = consistentCandidates(excerpt, result.candidates);
    return candidates.length
      ? { ok: true, candidates }
      : {
          ok: false,
          message:
            "The wording is ambiguous. Check who received the money and any conditions before saving.",
        };
  } catch {
    return unavailable;
  }
}
