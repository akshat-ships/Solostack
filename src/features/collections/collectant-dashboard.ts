import "server-only";

import { z } from "zod";
import { collectantRequestSchema } from "./collectant-command-schema";
import type { CollectantScope } from "./collectant-journal";
import type { createCollectantService } from "./collectant-service";
import { assertCollectantOperator } from "./collectant-journal";

export type CaseTarget = Pick<CollectantScope, "organizationId" | "actorId"> & {
  caseId: string; revision: number; day: string; payerRoot?: string;
};

/** Scope and target are captured at page render. Re-resolve identity and role
 * for every submission before the repository checks membership under lock. */
export async function saveDashboardCase(
  current: CollectantScope, target: CaseTarget, today: string, raw: unknown,
  service: ReturnType<typeof createCollectantService>,
) {
  assertCollectantOperator(current);
  if (current.organizationId !== target.organizationId || current.actorId !== target.actorId || target.day !== today) {
    throw new Error("Session changed");
  }
  const request = collectantRequestSchema.parse(raw);
  z.string().uuid().parse(request.requestId);
  if (request.kind === "enroll" && request.intake.payerRoot !== target.payerRoot) throw new Error("Payer link changed");
  if (request.caseId !== target.caseId || (request.kind === "enroll" ? target.revision !== 0
    : request.command.expectedRevision !== target.revision)) throw new Error("Case changed");
  const result = await service.submit(request);
  return { caseId: result.state.id, revision: result.state.revision };
}
