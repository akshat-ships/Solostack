import "server-only";

import { allocationRequestSchema, planAllocationCommit, prepareAllocation, recoverAllocationRetry, type AllocationCommit, type AllocationProposal, type AllocationReceipt, type AllocationSnapshot } from "./collectant-allocation";
import { assertCollectantOperator, type CollectantScope } from "./collectant-journal";

/** Real adapter must recheck membership, bank-account ownership, immutable
 * source version and independent receipt evidence, serialize allocation keys
 * across native/manual/external payment paths, and atomically commit the
 * allocation registry, review receipt, case event and case head. Both case and
 * evidence heads are locked/CAS checked. No network or model in the callback.
 * Do not implement this as multiple independent Supabase client writes. */
export interface CollectantAllocationRepository {
  read(scope: CollectantScope, caseId: string): Promise<AllocationSnapshot>;
  transact<T>(scope: CollectantScope, caseId: string, requestId: string, plan: (snapshot: AllocationSnapshot, prior: AllocationReceipt | null, authorize: (proposal: AllocationProposal, reviewReference: string) => boolean) => { commit: AllocationCommit | null; result: T }): Promise<T>;
}

export function createCollectantAllocationService(repository: CollectantAllocationRepository, resolveScope: () => Promise<CollectantScope>, clock: () => { today: string; now: string }) {
  async function scope() { const current = await resolveScope(); assertCollectantOperator(current); return current; }
  return {
    async preview(caseId: string) {
      const current = await scope();
      if (typeof caseId !== "string" || !caseId.trim() || caseId.trim() !== caseId || caseId.length > 160) throw new Error("Allocation unavailable");
      const loaded = await repository.read(current, caseId);
      const { today, now } = clock();
      return prepareAllocation(loaded, current, caseId, today, now);
    },
    async confirm(raw: unknown) {
      const current = await scope();
      const request = allocationRequestSchema.parse(raw);
      return repository.transact<{ receipt: AllocationReceipt; replayed: boolean }>(current, request.caseId, request.requestId, (loaded, prior, authorize) => {
        if (prior) return { commit: null, result: { receipt: recoverAllocationRetry(loaded, request, current, prior), replayed: true } };
        const { today, now } = clock();
        const commit = planAllocationCommit(loaded, request, current, today, now, authorize);
        return { commit, result: { receipt: commit.receipt, replayed: false } };
      });
    },
  };
}
