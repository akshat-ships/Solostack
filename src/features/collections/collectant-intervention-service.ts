import "server-only";

import { interventionRequestSchema, planInterventionApproval, planInterventionCompletion, prepareIntervention, recoverInterventionRetry, type InterventionApproval, type InterventionCommit, type InterventionProposal, type InterventionRecord, type InterventionRequest, type InterventionSnapshot } from "./collectant-intervention";
import { assertCollectantOperator, type CollectantScope } from "./collectant-journal";

type TransactionAuthority = { approve: (proposal: InterventionProposal, review: string) => boolean; resolveActual: (proposal: InterventionProposal, reference: string) => { performedAt: string } | null };
/** Future adapter must verify current membership, recipient authority, payment
 * state and legacy reminder ownership; lock both heads and source versions.
 * Unique approval completion and actual action source identity per workspace
 * across all cases/channels. Commit linked record and case event atomically.
 * Actual evidence is retrieved from authorized records, never caller proof.
 * No contact/send dispatch occurs within this service or transaction. */
export interface CollectantInterventionRepository {
  read(scope: CollectantScope, caseId: string): Promise<InterventionSnapshot>;
  transact<T>(scope: CollectantScope, request: InterventionRequest, plan: (snapshot: InterventionSnapshot, prior: InterventionRecord | null, approval: InterventionApproval | null, authority: TransactionAuthority) => { commit: InterventionCommit | null; result: T }): Promise<T>;
}

export function createCollectantInterventionService(repository: CollectantInterventionRepository, resolveScope: () => Promise<CollectantScope>, clock: () => { today: string; now: string }) {
  async function scope() { const current = await resolveScope(); assertCollectantOperator(current); return current; }
  return {
    async preview(caseId: string) {
      const current = await scope();
      if (typeof caseId !== "string" || !caseId.trim() || caseId.trim() !== caseId || caseId.length > 160) throw new Error("Intervention unavailable");
      const loaded = await repository.read(current, caseId);
      return prepareIntervention(loaded, current, caseId, clock().today);
    },
    async submit(raw: unknown) {
      const current = await scope();
      const request = interventionRequestSchema.parse(raw);
      return repository.transact<{ record: InterventionRecord; replayed: boolean }>(current, request, (loaded, prior, approval, authority) => {
        if (prior) return { commit: null, result: { record: recoverInterventionRetry(loaded, request, current, prior), replayed: true } };
        const { today, now } = clock();
        if (request.kind === "complete" && !approval) throw new Error("Intervention approval unavailable");
        const commit = request.kind === "approve" ? planInterventionApproval(loaded, request, current, today, now, authority.approve) : planInterventionCompletion(loaded, request, current, today, now, approval!, authority.resolveActual);
        return { commit, result: { record: commit.record, replayed: false } };
      });
    },
  };
}
