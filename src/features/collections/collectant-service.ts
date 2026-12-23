import "server-only";

import { collectantRequestSchema, type CollectantEvent } from "./collectant-command-schema";
import { appendCollectantRequest, assertCollectantOperator, collectantSourceKey, replayCollectantJournal, type CollectantScope, type JournalProjection, type JournalResult } from "./collectant-journal";
import { ALLOCATION_PREFIX } from "./collectant-allocation";
import { INTERVENTION_PREFIX } from "./collectant-intervention";

export type CollectantCommit = { event: CollectantEvent; expectedRevision: number; sourceKey: string | null };
/** Head revision must come from the authoritative case row, not events.length. */
export type CollectantHistoryRead = { headRevision: number; events: readonly unknown[] };

/** Durable repository contract. See the isolated PostgreSQL adapter.
 * Both methods verify CURRENT workspace membership/role under the authenticated
 * session. transact must serialize conflicting case writers, recheck membership
 * and atomically enforce unique (workspace, sourceKey), (workspace, caseId,
 * revision), and (workspace, caseId, requestId). Commit or rollback the entire
 * callback plan; do not return result before commit succeeds. The callback is
 * synchronous and pure, with no network, model or side effects. */
export interface CollectantRepository {
  read(scope: CollectantScope, caseId: string): Promise<CollectantHistoryRead>;
  transact<T>(scope: CollectantScope, caseId: string, plan: (current: CollectantHistoryRead) => { commit: CollectantCommit | null; result: T }): Promise<T>;
}

function completeHistory(read: CollectantHistoryRead) {
  if (!Number.isSafeInteger(read.headRevision) || read.headRevision < 0 || read.headRevision !== read.events.length) throw new Error("Incomplete Collectant history.");
  return read.events;
}

/** The scope resolver and review clock MUST be server-owned. This is an
 * internal service factory, not a server action or API. It cannot send email,
 * execute an intervention, verify a bank payment or write a native invoice. */
export function createCollectantService(repository: CollectantRepository, resolveScope: () => Promise<CollectantScope>, reviewDay: () => string) {
  async function scope() {
    const current = await resolveScope();
    assertCollectantOperator(current);
    return current;
  }
  return {
    async getCase(caseId: string): Promise<JournalProjection | null> {
      const current = await scope();
      if (typeof caseId !== "string" || !caseId.trim() || caseId.length > 160 || caseId.trim() !== caseId) throw new Error("Collectant case unavailable.");
      const journal = completeHistory(await repository.read(current, caseId));
      return journal.length ? replayCollectantJournal(journal, current.organizationId, caseId) : null;
    },
    async submit(raw: unknown): Promise<JournalResult> {
      const current = await scope();
      const request = collectantRequestSchema.parse(raw);
      // Allocation-linked receipt identity is reserved for the allocation
      // transaction path, never an ordinary operator attestation.
      if (request.requestId.toLowerCase().startsWith(ALLOCATION_PREFIX) || (request.kind === "command" && request.command.reference.toLowerCase().startsWith(ALLOCATION_PREFIX))) throw new Error("Reserved allocation reference");
      if (request.requestId.toLowerCase().startsWith(INTERVENTION_PREFIX) || (request.kind === "command" && (request.command.reference.toLowerCase().startsWith(INTERVENTION_PREFIX) || request.command.type === "mail_sync" || request.command.type === "email_outcome" || request.command.type === "approve" || request.command.type === "complete"))) throw new Error("Use the supervised intervention service");
      return repository.transact(current, request.caseId, (loaded) => {
        const journal = completeHistory(loaded);
        // Use fresh loaded journal and server day inside every transaction plan.
        const result = appendCollectantRequest(journal, request, current, reviewDay());
        return { result, commit: result.appended ? { event: result.appended, expectedRevision: loaded.headRevision, sourceKey: result.appended.kind === "enroll" ? collectantSourceKey(result.state) : null } : null };
      });
    },
  };
}
