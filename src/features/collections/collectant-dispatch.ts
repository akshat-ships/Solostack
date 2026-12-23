import "server-only";

import { z } from "zod";
import { istDateOf } from "@/features/compliance/msme/claim";
import { checkContact, type ContactToken } from "./collectant-contact-review";
import type { CaseTarget } from "./collectant-dashboard";
import { readDraft } from "./collectant-draft";
import { recordEmailOutcome } from "./collectant-email-outcome";
import { assertCollectantOperator, replayCollectantJournal, type CollectantScope, type CaseJournal } from "./collectant-journal";
import { postgresCollectantRepository, type ReviewRpc } from "./collectant-postgres";

const id = z.string().min(1).max(160).refine(s => s === s.trim());
const claim = z.object({ dispatchId: z.string().uuid(), contactVersion: id }).strict();
const stored = z.object({ dispatchId: z.string().uuid(), messageId: id.nullable() }).strict();
const ack = z.object({ dispatchId: z.string().uuid(), messageId: id }).strict();

export type Outbound = ContactToken & z.infer<typeof claim> & {
  organizationId: string; caseId: string; route: string; subject: string; body: string;
};

// Trusted integration only. Resolve the exact versioned route and deduplicate by
// dispatchId. A provider acknowledgement is never evidence of delivery.
export type DispatchProvider = {
  submit: (message: Readonly<Outbound>) => Promise<unknown>;
  lookup: (org: string, dispatchId: string) => Promise<unknown>;
  receipt: (org: string, messageId: string) => Promise<unknown>;
};

function context(scope: CollectantScope, target: CaseTarget) {
  assertCollectantOperator(scope);
  if (scope.organizationId !== target.organizationId || scope.actorId !== target.actorId || target.day !== istDateOf())
    throw new Error("Dispatch session changed");
  return { org: scope.organizationId, actor: scope.actorId, id: target.caseId, day: target.day, expected: target.revision };
}

async function acknowledge(rpc: ReviewRpc, ctx: ReturnType<typeof context>, dispatchId: string, raw: unknown) {
  const result = ack.parse(raw);
  if (result.dispatchId !== dispatchId || await rpc({ ...ctx, op: "dispatch_ack", ...result }) !== true)
    throw new Error("Unconfirmed submission");
  return result.messageId;
}

type InspectThread = (sent: string) => Promise<{ version: string; pending: number }>;

export async function verifyPriorContact(events: CaseJournal, actor: string, inspect?: InspectThread) {
  const delivered = events.flatMap(e => e.kind === "command" && e.command.type === "email_outcome" &&
    e.command.status === "delivered" ? [{ actor: e.actorId, sent: e.command.reference }] : []);
  const prior = delivered[0];
  let checkedVersion: string | undefined;
  if (prior) {
    if (!inspect || prior.actor !== actor || delivered.length !== 1) throw new Error("Verify all prior threads");
    const result = await inspect(prior.sent);
    if (result.pending !== 0) throw new Error("Review new replies");
    checkedVersion = z.string().uuid().parse(result.version);
  }
  return { checkedVersion, checkedSent: prior?.sent };
}

export async function submitApprovedEmail(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget,
  approved: ContactToken, provider: Pick<DispatchProvider, "submit">,
  inspect?: InspectThread) {
  const ctx = context(scope, target);
  const loaded = await postgresCollectantRepository(rpc).read(scope, target.caseId);
  const { state, events } = replayCollectantJournal(loaded.events, ctx.org, ctx.id);
  if (state.revision !== target.revision || loaded.headRevision !== target.revision) throw new Error("Case changed");
  const draft = await readDraft(rpc, scope, state, target.day);
  if (!draft?.approved || draft.version !== approved.copyVersion || /[\r\n]/.test(draft.subject))
    throw new Error("Wording changed");
  const review = await checkContact(rpc, scope, target, draft);
  const token = review.token;
  if (!review.approved || !review.route || !token || token.proposalKey !== approved.proposalKey ||
      token.sourceVersion !== approved.sourceVersion) throw new Error("Contact approval changed");
  const message = { ...token, route: review.route, subject: draft.subject, body: draft.body };
  const checked = await verifyPriorContact(events, ctx.actor, inspect);
  const reserved = claim.parse(await rpc({ op: "dispatch_claim", ...ctx, ...message, key: draft.key,
    ...checked }));
  try {
    const raw = await provider.submit({ ...reserved, ...message, organizationId: ctx.org, caseId: ctx.id });
    await acknowledge(rpc, ctx, reserved.dispatchId, raw);
    return "accepted" as const;
  } catch {
    // Includes lost acknowledgements and uncertain network failures. Never retry send.
    return "unconfirmed" as const;
  }
}

export async function reconcileDispatch(rpc: ReviewRpc, scope: CollectantScope, target: CaseTarget,
  provider: Pick<DispatchProvider, "lookup" | "receipt">) {
  const ctx = context(scope, target);
  const row = stored.parse(await rpc({ ...ctx, op: "dispatch_read" }));
  const messageId = row.messageId ?? await acknowledge(rpc, ctx, row.dispatchId, await provider.lookup(ctx.org, row.dispatchId));
  return recordEmailOutcome(rpc, scope, target, ctx.day, messageId, (org, msg) => provider.receipt(org, msg));
}
