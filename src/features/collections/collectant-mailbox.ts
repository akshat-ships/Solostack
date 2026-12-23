import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { encryptToken, decryptToken } from "@/features/scheduling/crypto";
import { nextCollectantTask } from "./collectant-workflow";
import { replayCollectantJournal, assertCollectantOperator, type CollectantScope } from "./collectant-journal";
import { postgresCollectantRepository, type ReviewRpc } from "./collectant-postgres";
import { syncGmailThread } from "./collectant-gmail";
import type { CaseTarget } from "./collectant-dashboard";

const permission = "https://www.googleapis.com/auth/gmail.metadata";
const endpoint = "https://gmail.googleapis.com/gmail/v1/users/me";
const digest = (v: string) => createHash("sha256").update(v).digest("base64url");
const random = () => randomBytes(32).toString("base64url");
const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,160}$/);
const stored = z.object({ mailbox: identifier, version: z.string().uuid(), secret: z.string().min(1) }).strict();
export const callbackPath = "/api/google/collectant/callback";
export const cookieName = "collectant_pkce";

export function mailboxConfig() {
  const client = process.env.COLLECTANT_GOOGLE_CLIENT_ID;
  const secret = process.env.COLLECTANT_GOOGLE_CLIENT_SECRET;
  const origin = process.env.NEXT_PUBLIC_APP_URL;
  if (!client || !secret || !origin || !process.env.TOKEN_ENCRYPTION_KEY || client === process.env.GOOGLE_CLIENT_ID) return null;
  const url = new URL(origin);
  if (url.protocol !== "https:" && !(url.hostname === "localhost" && url.protocol === "http:")) return null;
  return { client, secret, callback: url.origin + callbackPath };
}

function context(scope: CollectantScope) {
  assertCollectantOperator(scope);
  return { org: scope.organizationId, actor: scope.actorId };
}

export function mailboxService(rpc: ReviewRpc, scope: CollectantScope, transport: typeof fetch = fetch) {
  const ctx = context(scope);
  function config() {
    const value = mailboxConfig();
    if (!value) throw new Error("Gmail connection unavailable");
    return value;
  }
  async function exchange(fields: Record<string,string>) {
    const { client, secret } = config();
    const response = await transport("https://oauth2.googleapis.com/token", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({ client_id: client, client_secret: secret, ...fields }),
    });
    if (!response.ok) throw new Error("Reconnect Gmail");
    const result = z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1).optional(),
      scope: z.string().optional(), token_type: z.literal("Bearer") }).parse(await response.json());
    if ((fields.grant_type === "authorization_code" || result.scope !== undefined) && result.scope !== permission)
      throw new Error("Unexpected Gmail permissions");
    return result;
  }
  async function get(path: string, token: string) {
    const res = await transport(endpoint + path, { method: "GET", headers: { Authorization: "Bearer " + token },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error("Gmail metadata unavailable");
    return res.json();
  }
  async function profile(token: string) {
    const data = await get("/profile?fields=emailAddress", token);
    return z.string().email().parse(data.emailAddress).toLowerCase();
  }
  async function read(job?: { id: string; lease: string }) {
    return stored.nullable().parse(await rpc({ op: "gmail_read", ...ctx, ...job }));
  }
  function unpack(box: z.infer<typeof stored>) {
    const text = decryptToken(box.secret);
    if (!text) throw new Error("Mailbox unavailable");
    const data = z.object({ org: z.literal(ctx.org), actor: z.literal(ctx.actor), client: z.literal(config().client),
      version: z.literal(box.version), email: z.string().email(), refresh: z.string().min(1) }).strict().parse(JSON.parse(text));
    if (digest(data.email) !== box.mailbox) throw new Error("Mailbox changed");
    return data;
  }
  return {
    async begin() {
      const { client, callback } = config();
      const state = random(), verifier = random();
      const challenge = digest(state + "." + verifier);
      if (await rpc({ ...ctx, op: "gmail_begin", challenge }) !== true) throw new Error("Connection unavailable");
      const params = new URLSearchParams({ client_id: client, redirect_uri: callback, response_type: "code",
        prompt: "consent", access_type: "offline", scope: permission, state,
        code_challenge_method: "S256", code_challenge: digest(verifier) });
      return { verifier, url: "https://accounts.google.com/o/oauth2/v2/auth?" + params };
    },
    async finish(state: string, verifier: string, code: string) {
      const { client, callback } = config();
      if (!code || ![state,verifier].every(s => /^[A-Za-z0-9_-]{43}$/.test(s))) throw new Error("Invalid callback");
      const generation = z.string().uuid().parse(await rpc({ ...ctx, op: "gmail_claim", challenge: digest(state + "." + verifier) }));
      const tokens = await exchange({ grant_type: "authorization_code", redirect_uri: callback, code, code_verifier: verifier });
      if (!tokens.refresh_token) throw new Error("Offline access unavailable");
      const email = await profile(tokens.access_token);
      const secret = encryptToken(JSON.stringify({ ...ctx, version: generation, client, email, refresh: tokens.refresh_token }));
      if (!secret || await rpc({ ...ctx, op: "gmail_finish", generation, mailbox: digest(email), secret }) !== true)
        throw new Error("Unable to save connection");
    },
    async status() {
      const box = await read();
      if (!box) return null;
      return { email: unpack(box).email, version: box.version };
    },
    async disconnect(version: string) {
      if (await rpc({ ...ctx, op: "gmail_disconnect", version: z.string().uuid().parse(version) }) !== true)
        throw new Error("Disconnect failed");
    },
    async scheduled(id: string, version: string, sentId: string) {
      return z.boolean().nullable().parse(await rpc({ ...ctx, op: "gmail_status", id, version, sentId }));
    },
    async schedule(id: string, version: string, sentId: string, enabled: boolean) {
      if (await rpc({ ...ctx, op: "gmail_schedule", id, version, sentId, enabled }) !== true)
        throw new Error("Schedule changed");
    },
    async sync(target: CaseTarget, version: string, sentId: string, lease?: string) {
      const claim = lease === undefined ? {} : { lease: z.string().uuid().parse(lease) };
      if (target.organizationId !== ctx.org || target.actorId !== ctx.actor) throw new Error("Scope changed");
      identifier.parse(sentId);
      const loaded = await postgresCollectantRepository(rpc).read(scope, target.caseId);
      const { state, events } = replayCollectantJournal(loaded.events, ctx.org, target.caseId);
      if (state.revision !== target.revision || loaded.headRevision !== target.revision ||
          nextCollectantTask(state, target.day).kind === "closed" || !events.some(e =>
            e.actorId === ctx.actor && e.kind === "command" && e.command.type === "email_outcome" &&
            e.command.status === "delivered" && e.command.reference === sentId)) throw new Error("Missing linked delivery");
      const box = await read(lease ? { id: target.caseId, lease } : undefined);
      if (!box || box.version !== version) throw new Error("Reconnect Gmail");
      const { refresh, email } = unpack(box);
      const access = (await exchange({ grant_type: "refresh_token", refresh_token: refresh })).access_token;
      if (await profile(access) !== email) throw new Error("Mailbox changed");
      const message = z.object({ id: z.literal(sentId), threadId: identifier, labelIds: z.array(z.string()) })
        .parse(await get("/messages/" + sentId + "?format=metadata&fields=id,threadId,labelIds", access));
      if (!message.labelIds.includes("SENT")) throw new Error("Missing sent message");
      const threadId = message.threadId;
      const guarded: ReviewRpc = input => rpc(input.op === "append" ?
        { ...input, ...claim, mailboxVersion: version, threadId, sentId } : input);
      return syncGmailThread(guarded, scope, target.caseId, async () => {
        if (await rpc({ ...ctx, ...claim, op: "gmail_bind", version, threadId, sentId, id: target.caseId,
          expected: target.revision }) !== true) throw new Error("Thread unavailable");
        return { ...scopeIdentity(scope), caseId: target.caseId, version, mailbox: box.mailbox, threadId, sentId,
          permitted: true, scopes: [permission], accessToken: access };
      }, transport);
    },
  };
}

function scopeIdentity({ organizationId, actorId }: CollectantScope) { return { organizationId, actorId }; }

const jobs = z.array(z.object({
  actor: z.string().uuid(), role: z.enum(["owner", "admin", "member"]), id: z.string(),
  head: z.number().int().positive(), sent: identifier, version: z.string().uuid(), lease: z.string().uuid(),
})).max(5);

export async function checkScheduledThreads(rpc: ReviewRpc, org: string, day: string, transport: typeof fetch = fetch) {
  const due = jobs.parse(await rpc({ op: "gmail_due", org }));
  const results = await Promise.allSettled(due.map(job => {
    const scope = { organizationId: org, actorId: job.actor, role: job.role };
    const target = { ...scope, caseId: job.id, revision: job.head, day };
    return mailboxService(rpc, scope, transport).sync(target, job.version, job.sent, job.lease);
  }));
  const totals = { checked: 0, added: 0, failed: 0 };
  for (const result of results) {
    if (result.status === "rejected") totals.failed++;
    else {
      totals.checked++;
      totals.added += result.value.added;
    }
  }
  return totals;
}
