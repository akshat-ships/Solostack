import { NextResponse } from "next/server";
import { z } from "zod";
import { istDateOf } from "@/features/compliance/msme/claim";
import { askIsoquant, isoquantReady } from "@/features/deals/isoquant";
import { identity } from "@/features/deals/server";
import { answerSchema, checkAnswer, instructions, LIMITS } from "@/features/deals/work-reading";
import { workReadingLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const body = z
  .object({
    text: z.string().max(LIMITS.text),
    images: z
      .array(
        z
          .string()
          .max(LIMITS.imageBytes)
          .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/),
      )
      .max(LIMITS.images),
  })
  .strict()
  .refine((b) => b.text.trim() || b.images.length);

const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Reads a chat or its screenshots. Nothing in the request or the answer is stored or logged. */
export async function POST(request: Request) {
  // Only JSON, so another site can't post here with a plain form.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({}, 415);
  const scope = await identity();
  if (!scope) return reply({}, 401);
  if (!isoquantReady()) return reply({}, 503);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) return reply({}, 400);
  if (!(await workReadingLimit(scope.actor_id)).ok) return reply({}, 429);
  const { text, images } = input.data;
  const answer = answerSchema.safeParse(
    await askIsoquant(instructions(istDateOf()), [
      { type: "text", text: text.trim() || "The messages are in the pictures." },
      ...images.map((url) => ({ type: "image_url" as const, image_url: { url } })),
    ]),
  );
  if (!answer.success) return reply({}, 502);
  return reply(checkAnswer(answer.data, text, images.length > 0));
}
