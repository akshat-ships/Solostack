import "server-only";

import { appendEvidenceJournal, evidenceJournalRequestSchema, replayEvidenceJournal, type EvidenceJournalEvent, type EvidenceJournalRequest } from "./collectant-evidence-journal";
import { assertCollectantOperator, type CollectantScope } from "./collectant-journal";

type EvidenceRead = { caseHead: number; evidenceHead: number; events: readonly unknown[] };
type EvidenceCommit = { expectedCaseRevision: number; expectedEvidenceRevision: number; event: EvidenceJournalEvent };
/** Future durable adapter contract. Read both authoritative heads and complete
 * history in one scoped snapshot. Transaction must recheck active membership,
 * source/document ownership and authority and atomically CAS BOTH heads.
 * authorize() is repository-owned and uses actual source records loaded in
 * that transaction, never a caller's attestation alone. It must verify the
 * registered fact/source/review status or explicit review reference and
 * replacement as appropriate. No SQL repository or public endpoint yet. */
export interface CollectantEvidenceRepository {
  read(scope: CollectantScope, caseId: string): Promise<EvidenceRead | null>;
  transact<T>(scope: CollectantScope, caseId: string, plan: (current: EvidenceRead, authorize: (command: EvidenceJournalRequest["command"]) => boolean) => { commit: EvidenceCommit | null; result: T }): Promise<T>;
}

export function createCollectantEvidenceService(repository: CollectantEvidenceRepository, resolveScope: () => Promise<CollectantScope>, reviewDay: () => string) {
  async function scope() { const current = await resolveScope(); assertCollectantOperator(current); return current; }
  return {
    async getEvidence(caseId: string) {
      const current = await scope();
      if (typeof caseId !== "string" || !caseId.trim() || caseId.length > 160 || caseId.trim() !== caseId) throw new Error("Evidence unavailable");
      const loaded = await repository.read(current, caseId);
      return loaded ? replayEvidenceJournal(loaded.events, current.organizationId, caseId, loaded.caseHead, loaded.evidenceHead) : null;
    },
    async submit(input: unknown) {
      const current = await scope();
      const request = evidenceJournalRequestSchema.parse(input);
      return repository.transact(current, request.caseId, (loaded, authorize) => {
        const result = appendEvidenceJournal(loaded.events, request, current, reviewDay(), loaded.caseHead, loaded.evidenceHead);
        if (result.appended && !authorize(result.appended.command)) throw new Error("Evidence source or review authority unavailable");
        return { result, commit: result.appended ? { expectedCaseRevision: loaded.caseHead, expectedEvidenceRevision: loaded.evidenceHead, event: result.appended } : null };
      });
    },
  };
}
