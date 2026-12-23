import "server-only";

import { z } from "zod";
import { COLLECTANT_CURRENCIES } from "./collectant-workflow";
import { planActionChain } from "./collectant-action-chain";
import { replayCollectantJournal, type CollectantScope } from "./collectant-journal";
import type { CollectantRepository } from "./collectant-service";

export type ReviewRpc = (input: Record<string, unknown>) => Promise<unknown>;
const readSchema = z.object({ headRevision: z.number().int().nonnegative(), events: z.array(z.unknown()) }).strict();
const dueSchema = z.object({
  id: z.string().min(1), head: z.number().int().positive(), version: z.number().int().positive(),
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), events: z.array(z.unknown()),
}).strict();
const identity = (s: CollectantScope) => ({ org: s.organizationId, actor: s.actorId });

function decision(events: readonly unknown[], org: string, id: string, day: string) {
  const { state } = replayCollectantJournal(events, org, id);
  if (state.audit.at(-1)!.on > day) throw new Error("Review predates the case");
  const plan = planActionChain(state, day);
  return { plan, wake: plan.task.kind === "wait" ? plan.task.reviewOn : null };
}

/** Optimistic planning. SQL locks the membership and checks the case revision
 * at commit. A concurrent winner forces a fresh replay, including request IDs. */
export function postgresCollectantRepository(rpc: ReviewRpc): CollectantRepository {
  async function read(scope: CollectantScope, id: string) {
    return readSchema.parse(await rpc({ op: "read", ...identity(scope), id }));
  }
  return {
    read,
    async transact(scope, id, prepare) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const current = await read(scope, id);
        const { commit, result } = prepare(current);
        if (!commit) return result;
        const { event, expectedRevision, sourceKey } = commit;
        const outcome = await rpc({
          op: "append", ...identity(scope), id, day: event.on, event, expected: expectedRevision, source: sourceKey,
          ...decision([...current.events, event], scope.organizationId, id, event.on),
        });
        if (z.boolean().parse(outcome)) return result;
      }
      throw new Error("Concurrent case change. Refresh before retrying.");
    },
  };
}

/** Database-only reassessment. A stale timer can never replace a newer decision. */
export async function runCollectantReviews(rpc: ReviewRpc, org: string, day: string) {
  const counts = { reviewed: 0, superseded: 0, failed: 0 };
  let cursor: { afterDay: string; afterId: string } | undefined;
  // Bound the per-workspace run. A bad history must not block the rest of its page.
  for (let page = 0; page < 5; page++) {
    const rows = z.array(z.unknown()).max(20).parse(await rpc({ op: "due", org, day, ...cursor }));
    for (const row of rows) {
      try {
        const { id, head, version, due, events } = dueSchema.parse(row);
        cursor = { afterDay: due, afterId: id };
        if (events.length !== head || due > day) throw new Error("Invalid review source");
        const outcome = await rpc({ op: "refresh", org, id, day, head, version, due, ...decision(events, org, id, day) });
        if (z.boolean().parse(outcome)) counts.reviewed++;
        else counts.superseded++;
      } catch {
        counts.failed++;
      }
    }
    if (rows.length < 20 || !cursor) break;
  }
  return counts;
}

const caseRow = z.object({
  id: z.string().min(1).max(160), payer: z.string(), reference: z.string(),
  currency: z.enum(COLLECTANT_CURRENCIES), remainingMinor: z.number().int().nonnegative(),
  kind: z.enum(["proposal", "review", "wait", "closed"]), title: z.string(), reviewOn: z.string().nullable(),
}).strict();

export async function listCollectantCases(rpc: ReviewRpc, scope: CollectantScope, after: string | null) {
  const rows = z.array(caseRow).max(26).parse(await rpc({ op: "list", ...identity(scope), after }));
  return { rows: rows.slice(0, 25), next: rows.length > 25 ? rows[24]!.id : null };
}
