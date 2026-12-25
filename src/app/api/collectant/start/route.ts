import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/features/auth/server";
import { isoquantReady } from "@/features/deals/isoquant";
import { autopilotOn, startChecked } from "@/features/deals/run-server";
import { settingsSchema } from "@/features/deals/run-store";
import { identity, listDeals } from "@/features/deals/server";
import { replay } from "@/features/deals/model";
import { LIMITS } from "@/features/deals/work-reading";
import { casePlanLimit } from "@/lib/rate-limit";
import { getServerSupabase } from "@/lib/supabase/server";
import type { DealDb } from "@/features/deals/repository";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const body = z
  .object({
    id: z.string().uuid(),
    settings: settingsSchema.omit({ skip: true }),
    proof: z.string().max(LIMITS.text),
    images: z
      .array(
        z
          .string()
          .max(LIMITS.imageBytes)
          .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/),
      )
      .max(LIMITS.images),
  })
  .strict();
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Checks what backs up a claim, and only then lets Collectant email the client. */
export async function POST(request: Request) {
  // Only JSON, so another site can't post here with a plain form.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({}, 415);
  if (!autopilotOn() || !isoquantReady()) return reply({}, 404);
  const [scope, user] = await Promise.all([identity(), getCurrentUser()]);
  if (!scope || !user?.email) return reply({}, 401);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) return reply({}, 400);
  if (!(await casePlanLimit(scope.actor_id)).ok) return reply({}, 429);
  const { id, settings, proof, images } = input.data;
  const history = await listDeals(scope).catch(() => null);
  if (!history || history.incomplete) return reply({}, 503);
  const deal = history.records.map(replay).find((d) => d.id === id);
  if (!deal?.recovery) return reply({}, 404);
  const db = (await getServerSupabase()) as unknown as DealDb;
  const result = await startChecked(db, { ...scope, deal_id: id }, deal, settings, {
    proof,
    images,
    own: user.email,
  });
  return result ? reply(result) : reply({}, 503);
}
