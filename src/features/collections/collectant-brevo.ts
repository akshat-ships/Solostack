import "server-only";

import { z } from "zod";
import type { CaseTarget } from "./collectant-dashboard";
import type { DispatchProvider, Outbound } from "./collectant-dispatch";
import type { ReviewRpc } from "./collectant-postgres";

const id = z.string().min(1).max(160);
const routeSchema = z.object({
  organizationId: z.string().uuid(), caseId: id, route: id, contactVersion: id,
  sender: z.string().email(), recipient: z.string().email(),
}).strict();
const hold = z.object({
  mine: z.boolean(), accepted: z.boolean(), day: z.string(), revision: z.number().int(), started: z.string(),
  details: z.object({ dispatchId: z.string().uuid(), route: id, contactVersion: id, copyVersion: z.number().int(),
    sourceVersion: z.number().int(), proposalKey: id, subject: z.string(), body: z.string() }).nullable(),
});
const report = z.object({ events: z.array(z.object({
  tag: z.string(), messageId: id, email: z.string(), from: z.string(), event: z.string(),
  date: z.string().datetime({ offset: true }),
})).min(1).max(99) });

export async function pendingDispatch(rpc: ReviewRpc, target: CaseTarget) {
  return hold.nullable().parse(await rpc({ op: "dispatch_status", org: target.organizationId,
    actor: target.actorId, day: target.day, id: target.caseId }));
}

// One explicitly configured test route. No address or credential comes from a form.
export function brevoRoute(target: CaseTarget) {
  const key = process.env.COLLECTANT_BREVO_API_KEY;
  if (!key || !process.env.COLLECTANT_BREVO_TEST_ROUTE) return null;
  const route = routeSchema.parse(JSON.parse(process.env.COLLECTANT_BREVO_TEST_ROUTE));
  if (route.organizationId !== target.organizationId || route.caseId !== target.caseId) return null;
  return { ...route, key };
}

type Route = NonNullable<ReturnType<typeof brevoRoute>>;
const endpoint = "https://api.brevo.com/v3/smtp/";
function match(route: Route, message: Outbound) {
  if (route.organizationId !== message.organizationId || route.caseId !== message.caseId ||
    route.route !== message.route || route.contactVersion !== message.contactVersion)
    throw new Error("Brevo route changed");
}
function options(route: Route): RequestInit {
  return { headers: { "api-key": route.key, "Content-Type": "application/json" },
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000) };
}

export function brevoSubmission(route: Route, transport: typeof fetch = fetch): Pick<DispatchProvider, "submit"> {
  return { async submit(message) {
    match(route, message);
    const response = await transport(endpoint + "email", { ...options(route), method: "POST",
      body: JSON.stringify({ sender: { email: route.sender }, to: [{ email: route.recipient }],
        subject: message.subject, textContent: message.body, tags: [message.dispatchId],
        headers: { IdempotencyKey: message.dispatchId } }) });
    if (response.status !== 201) throw new Error("Brevo submission unconfirmed");
    const { messageId } = z.object({ messageId: id }).parse(await response.json());
    return { dispatchId: message.dispatchId, messageId };
  } };
}

export async function brevoEvidence(route: Route, pending: z.infer<typeof hold>, transport: typeof fetch = fetch) {
  if (!pending.mine || !pending.details) throw new Error("Original operator required");
  const { dispatchId, contactVersion, ...copy } = pending.details;
  const { organizationId, caseId } = route;
  match(route, { ...pending.details, organizationId, caseId });
  const url = new URL(endpoint + "statistics/events");
  url.searchParams.set("tags", JSON.stringify([dispatchId]));
  url.searchParams.set("limit", "100");
  const response = await transport(url, options(route));
  if (!response.ok) throw new Error("Brevo history unavailable");
  const { events } = report.parse(await response.json());
  const messageId = events[0]!.messageId;
  if (events.some(e => e.tag !== dispatchId || e.messageId !== messageId || e.email !== route.recipient ||
      e.from !== route.sender || Date.parse(e.date) > Date.now())) throw new Error("Unverified Brevo history");
  const final = events.filter(e => ["delivered", "hardBounce", "hardBounces"].includes(e.event));
  return {
    async lookup(org: string, key: string) {
      if (org !== organizationId || key !== dispatchId) throw new Error("Dispatch changed");
      return { dispatchId, messageId };
    },
    async receipt(org: string, message: string) {
      if (org !== organizationId || message !== messageId || final.length !== 1 || contactVersion !== route.contactVersion)
        throw new Error("Delivery unresolved");
      const event = final[0]!;
      return { ...copy, organizationId, caseId, messageId, occurredAt: new Date(event.date).toISOString(),
        status: event.event === "delivered" ? "delivered" : "bounced" };
    },
  };
}
