import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { checkContact } from "./collectant-contact-review";
import type { CaseTarget } from "./collectant-dashboard";
import { readDraft } from "./collectant-draft";
import { appendCollectantRequest, assertCollectantOperator, replayCollectantJournal, type CollectantScope } from "./collectant-journal";
import { postgresCollectantRepository, type ReviewRpc } from "./collectant-postgres";
import { INTERVENTION_PREFIX } from "./collectant-intervention";

const id = z.string().trim().min(1).max(160);
const receipt = z.object({
  organizationId: id, caseId: id, messageId: id, route: id, status: z.enum(["delivered", "bounced"]),
  occurredAt: z.string().datetime(), proposalKey: z.string().regex(/^[a-f0-9]{64}$/),
  copyVersion: z.number().int().positive(), sourceVersion: z.number().int().positive(),
  subject: z.string().min(1).max(240), body: z.string().min(1).max(1600),
}).strict();
const hash = (value: string[]) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

// Internal integration boundary. The resolver reads an authenticated, immutable
// provider record. Never accept a browser assertion as delivery evidence.
export async function recordEmailOutcome(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget,
  day: string, messageId: string, resolve: (org: string, messageId: string) => Promise<unknown>) {
  assertCollectantOperator(scope);
  const { organizationId, actorId } = scope;
  if (target.organizationId !== organizationId || target.actorId !== actorId || target.day !== day)
    throw new Error("Review session changed");
  const source = receipt.parse(await resolve(organizationId, id.parse(messageId)));
  if (source.organizationId !== organizationId || source.caseId !== target.caseId || source.messageId !== messageId)
    throw new Error("Message scope mismatch");
  const { status, occurredAt, copyVersion, sourceVersion, proposalKey, route } = source;
  const request = { kind: "command", caseId: target.caseId, requestId: INTERVENTION_PREFIX + hash([organizationId, messageId]),
    command: { type: "email_outcome", expectedRevision: target.revision, reference: messageId, status,
      occurredAt, copyVersion, sourceVersion, proposalKey, route, contentHash: hash([source.subject, source.body]) } };
  const repo = postgresCollectantRepository(rpc);
  const history = await repo.read(scope, target.caseId);
  if (history.headRevision !== history.events.length) throw new Error("Incomplete case history");
  const prior = replayCollectantJournal(history.events, organizationId, target.caseId);
  if (prior.events.some(e => e.requestId === request.requestId))
    return appendCollectantRequest(prior.events, request, scope, day);
  if (target.revision !== history.headRevision) throw new Error("Case changed");
  const draft = await readDraft(rpc, scope, prior.state, day);
  if (!draft?.approved || draft.version !== copyVersion || source.subject !== draft.subject || source.body !== draft.body)
    throw new Error("Wording mismatch");
  const review = await checkContact(rpc, scope, target, draft);
  if (!review.approved || review.route !== route || review.token?.sourceVersion !== sourceVersion ||
      review.token.proposalKey !== proposalKey) throw new Error("Contact approval unavailable");
  return repo.transact(scope, target.caseId, loaded => {
    if (loaded.headRevision !== loaded.events.length) throw new Error("Incomplete case history");
    const result = appendCollectantRequest(loaded.events, request, scope, day);
    return { result, commit: result.appended ? { event: result.appended, expectedRevision: target.revision, sourceKey: null } : null };
  });
}
