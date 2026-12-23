import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { istDateOf } from "@/features/compliance/msme/claim";
import { appendCollectantRequest, assertCollectantOperator, replayCollectantJournal, type CollectantScope } from "./collectant-journal";
import { INTERVENTION_PREFIX } from "./collectant-intervention";
import { postgresCollectantRepository, type ReviewRpc } from "./collectant-postgres";
import { nextCollectantTask, type PendingMail } from "./collectant-workflow";

const key = z.string().regex(/^[A-Za-z0-9_-]{1,160}$/);
const binding = z.object({
  organizationId: key, actorId: key, caseId: key, mailbox: key, threadId: key, sentId: key,
  version: key, permitted: z.literal(true), scopes: z.array(z.string()), accessToken: z.string().min(1),
}).strict();
type Binding = z.infer<typeof binding>;
export type ResolveGmailThread = (org: string, actor: string, caseId: string) => Promise<Binding | null>;
const thread = z.object({
  id: key, messages: z.array(z.object({
    id: key, threadId: key, internalDate: z.string().regex(/^\d{1,15}$/),
    labelIds: z.array(z.string()).default([]),
    payload: z.object({ headers: z.array(z.object({ name: z.string(), value: z.string() })).default([]) }).default({}),
  })).min(1).max(500),
});
type Message = z.infer<typeof thread>["messages"][number];
function header(m: Message, name: string) {
  const matches = m.payload.headers.filter(h => h.name.toLowerCase() === name);
  const value = matches[0]?.value.trim();
  return matches.length === 1 && value && /^<[^<>\s]+>$/.test(value) ? value : null;
}
const digest = (parts: string[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");

// Trusted integration only. A send-as grant is never sufficient. The resolver
// owns the verified case/mailbox binding, permission version and access token.
export async function syncGmailThread(rpc: ReviewRpc, scope: CollectantScope, caseId: string,
  resolve: ResolveGmailThread, transport: typeof fetch = fetch, now = () => new Date()) {
  assertCollectantOperator(scope);
  const { organizationId: org, actorId: actor } = scope;
  const repo = postgresCollectantRepository(rpc);
  async function grant() {
    const g = binding.parse(await resolve(org, actor, caseId));
    if (g.organizationId !== org || g.actorId !== actor || g.caseId !== caseId ||
        !g.scopes.includes("https://www.googleapis.com/auth/gmail.metadata")) throw new Error("Gmail metadata permission required");
    return g;
  }
  const g = await grant();
  const original = await repo.read(scope, caseId);
  const journal = replayCollectantJournal(original.events, org, caseId);
  if (original.headRevision !== journal.state.revision || nextCollectantTask(journal.state, istDateOf(now())).kind === "closed" ||
      !journal.events.some(e =>
    e.kind === "command" && e.command.type === "email_outcome" && e.command.status === "delivered" && e.command.reference === g.sentId))
    throw new Error("No linked delivery");
  const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/threads/" + g.threadId);
  url.searchParams.set("format", "metadata");
  for (const h of ["Message-ID", "In-Reply-To"]) url.searchParams.append("metadataHeaders", h);
  url.searchParams.set("fields", "id,messages(id,threadId,internalDate,labelIds,payload/headers)");
  const response = await transport(url, { method: "GET", redirect: "error", cache: "no-store",
    signal: AbortSignal.timeout(10000), headers: { Authorization: "Bearer " + g.accessToken } });
  if (!response.ok) throw new Error("Gmail thread unavailable");
  const data = thread.parse(await response.json());
  const anchor = data.messages.find(m => m.id === g.sentId && m.labelIds.includes("SENT"));
  if (!anchor || data.id !== g.threadId || data.messages.some(m => m.threadId !== data.id) ||
      new Set(data.messages.map(m => m.id)).size !== data.messages.length) throw new Error("Thread binding changed");
  const current = await grant();
  if (current.version !== g.version || current.mailbox !== g.mailbox || current.threadId !== g.threadId || current.sentId !== g.sentId)
    throw new Error("Refresh mailbox permission");
  const clock = now(), today = istDateOf(clock);
  if (Number(anchor.internalDate) > clock.getTime()) throw new Error("Future delivery");
  return repo.transact(scope, caseId, loaded => {
    const { state, events } = replayCollectantJournal(loaded.events, org, caseId);
    if (loaded.headRevision !== state.revision || nextCollectantTask(state, today).kind === "closed") throw new Error("Case unavailable");
    const seen = new Set<string>();
    const sent = new Map<string, number>();
    for (const e of events) {
      if (e.kind !== "command") continue;
      const c = e.command;
      if (c.type === "mail_sync") for (const item of c.items) seen.add(item.key);
      if (c.type === "email_outcome" && c.status === "delivered") sent.set(c.reference, e.revision);
    }
    const items: PendingMail[] = [];
    for (const m of data.messages) {
      const time = Number(m.internalDate);
      if (time < Number(anchor.internalDate) || m.labelIds.some(l => l === "SENT" || l === "DRAFT")) continue;
      if (time > clock.getTime()) throw new Error("Future message");
      const key = digest([org, g.mailbox, m.id]);
      if (seen.has(key)) continue;
      const parent = header(m, "in-reply-to");
      const matches = parent ? data.messages.filter(p => header(p,"message-id") === parent) : [];
      const p = matches.length === 1 ? matches[0] : undefined;
      const delivery = p?.labelIds.includes("SENT") && Number(p.internalDate) <= time ? sent.get(p.id) ?? null : null;
      items.push({ key, delivery, receivedAt: new Date(time).toISOString() });
    }
    if (items.length > 100) throw new Error("Thread requires manual review");
    const result = { added: items.length, pending: (state.pendingMail?.length ?? 0) + items.length };
    if (!items.length) return { result, commit: null };
    const requestId = INTERVENTION_PREFIX + digest(["gmail", caseId, ...items.map(m => m.key).sort()]);
    const review = appendCollectantRequest(events, { kind: "command", requestId, caseId, command: {
      type: "mail_sync", expectedRevision: state.revision, reference: "Gmail thread metadata", items,
    } }, scope, today);
    return { result, commit: { event: review.receipt, expectedRevision: state.revision, sourceKey: null } };
  });
}
