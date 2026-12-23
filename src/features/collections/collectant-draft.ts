import "server-only";

import { createHash } from "node:crypto";
import { strategyQuestions } from "./collectant-strategy";
import { z } from "zod";
import { nextCollectantTask, remainingCash, type CollectantCase } from "./collectant-workflow";
import { assertCollectantOperator, replayCollectantJournal, type CollectantScope } from "./collectant-journal";
import { postgresCollectantRepository, type ReviewRpc } from "./collectant-postgres";
import type { CaseTarget } from "./collectant-dashboard";

const body = z.string().min(1).max(1600).refine(s => !!s.trim() && !/[\p{Cc}\p{Cf}]/u.test(s.replaceAll("\n", "")));
const receipt = z.object({ version: z.number().int().positive(), key: z.string(), body, approved: z.boolean() }).strict();
const submission = z.object({
  key: z.string().length(64), version: z.number().int().nonnegative(), body, approved: z.boolean(),
}).strict();
export type DraftDecision = z.infer<typeof submission>;
export type DraftReview = DraftDecision & { subject: string };

export function composeDraft(state: CollectantCase, day: string, org: string, statusQuestion?: string) {
  const task = nextCollectantTask(state, day);
  if (task.kind !== "proposal" || state.approval) return null;
  const money = (minor: number) => new Intl.NumberFormat("en-IN", {
    style: "currency", currency: state.intake.currency, currencyDisplay: "code",
  }).format(minor / 100);
  let question: string;
  switch (task.action) {
    case "request_status":
      question = statusQuestion ?? "Could you confirm the next payment date and let me know if anything is holding up processing?";
      break;
    case "resolve_document":
      question = "Which document is still needed, and where should I submit it? Could you confirm when payment can be processed once you receive it?";
      break;
    case "identify_approver":
      question = "Could you confirm who is handling the remaining approval and when you expect it to be complete?";
      break;
    case "request_payment_plan":
      question = "Could you propose an initial payment amount and date, along with dates for the remaining balance? I’ll review the proposed schedule before confirming.";
      break;
    case "clarify_dependency":
      question = "Could you clarify which step is pending with your client, who handles payment at your agency and when your team expects to pay this invoice?";
      break;
    case "follow_up_commitment": {
      const promise = state.policy.promise;
      if (!promise) return null;
      const followUp = statusQuestion === strategyQuestions.owner
        ? statusQuestion
        : "Could you confirm whether the transfer went through or share a revised payment date?";
      question = `We expected ${money(promise.amount)} on ${promise.date}. ${followUp}`;
      break;
    }
    default: return null;
  }
  const ref = state.intake.reference;
  if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(ref)) return null;
  const subject = "Payment update for invoice " + ref;
  const message = `Hello,\n\nOur records show ${money(remainingCash(state))} outstanding on invoice ${ref}, due ${state.intake.dueDate}.\n\n${question}\n\nThank you.`;
  const key = createHash("sha256").update(JSON.stringify([org, state.id, state.revision, day, task.action, subject, message])).digest("hex");
  return { key, subject, body: message };
}

export async function readDraft(rpc: ReviewRpc, scope: CollectantScope, state: CollectantCase, day: string): Promise<DraftReview | null> {
  assertCollectantOperator(scope);
  const draft = composeDraft(state, day, scope.organizationId);
  if (!draft) return null;
  const prior = receipt.nullable().parse(await rpc({ op: "draft", org: scope.organizationId, actor: scope.actorId,
    id: state.id, expected: state.revision, day }));
  if (prior?.key === draft.key) return { ...draft, ...prior };
  return { ...draft, version: prior?.version ?? 0, approved: false };
}

// Wording sign-off never creates an intervention, recipient, or delivery instruction.
export async function prepareDraftDecision(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget, day: string, raw: unknown) {
  assertCollectantOperator(scope);
  if (scope.organizationId !== target.organizationId || scope.actorId !== target.actorId || day !== target.day) throw new Error("Session changed");
  const input = submission.parse(raw);
  const history = await postgresCollectantRepository(rpc).read(scope, target.caseId);
  if (history.headRevision !== target.revision || history.events.length !== target.revision) throw new Error("Case changed");
  const { state } = replayCollectantJournal(history.events, scope.organizationId, target.caseId);
  const draft = composeDraft(state, day, scope.organizationId);
  if (!draft || input.key !== draft.key) throw new Error("Draft unavailable");
  const wording = input.body === draft.body ? "standard" : Object.entries(strategyQuestions)
    .find(([, question]) => composeDraft(state, day, scope.organizationId, question)?.body === input.body)?.[0] ?? "edited";
  return { org: scope.organizationId, actor: scope.actorId, id: target.caseId,
    expected: state.revision, day, ...input, wording, subject: draft.subject };
}

export async function reviewDraft(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget, day: string, raw: unknown) {
  const decision = await prepareDraftDecision(rpc, scope, target, day, raw);
  const saved = await rpc({ op: "review_copy", ...decision });
  if (saved !== true) throw new Error("Draft changed");
}
