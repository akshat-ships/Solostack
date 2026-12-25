import { NextResponse } from "next/server";
import { z } from "zod";
import { istDateOf } from "@/features/compliance/msme/claim";
import { canPlan } from "@/features/deals/case-plan";
import { askIsoquant, isoquantReady } from "@/features/deals/isoquant";
import { makePlan } from "@/features/deals/make-plan";
import { payerContext, replay } from "@/features/deals/model";
import { identity, listDeals, listPlans } from "@/features/deals/server";
import { casePlanLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const body = z.object({ id: z.string().uuid(), chat: z.string().max(20_000) }).strict();
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Drafts a plan for one saved case. The chat is used once and never stored or logged. */
export async function POST(request: Request) {
  // Only JSON, so another site can't post here with a plain form.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({}, 415);
  const scope = await identity();
  if (!scope) return reply({}, 401);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) return reply({}, 400);
  if (!(await casePlanLimit(scope.actor_id)).ok) return reply({}, 429);
  const today = istDateOf();
  const [history, plans] = await Promise.all([listDeals(scope), listPlans(scope)]).catch(() => [
    null,
    null,
  ]);
  if (!history || !plans || history.incomplete) return reply({}, 503);
  const deals = history.records.map(replay);
  const deal = deals.find((d) => d.id === input.data.id);
  if (!deal) return reply({}, 404);
  if (!canPlan(deal, today, payerContext(deals, deal).restricted)) return reply({}, 409);
  const sent = plans[deal.id]?.plan.steps.filter((s) => s.state === "sent") ?? [];
  // Every call shares one deadline, so a slow answer ends in the fixed plan, not a dropped request.
  const deadline = Date.now() + 50_000;
  const plan = await makePlan(
    async (system, user) => {
      const left = deadline - Date.now();
      if (!isoquantReady() || left < 3000) return null;
      return askIsoquant(system, [{ type: "text", text: user }], Math.min(left, 25_000));
    },
    deal,
    today,
    input.data.chat.trim().slice(-8000),
    sent,
  );
  return reply(plan);
}
