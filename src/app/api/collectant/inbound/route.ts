import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireServerEnv } from "@/config/env";
import { autopilotOn, takeReply } from "@/features/deals/run-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const body = z.object({
  token: z.string().regex(/^[0-9a-f]{32}$/),
  messageId: z.string().max(1000).nullish(),
  from: z.string().trim().toLowerCase().email().max(200),
  text: z.string().max(1_000_000),
});
const same = (a: string, b: string) => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** A client's reply to one case, passed on by the email worker with the shared secret. */
export async function POST(req: Request) {
  if (!autopilotOn()) return new Response(null, { status: 404 });
  const { supportInboundSecret } = requireServerEnv();
  const given = req.headers.get("authorization") ?? "";
  if (!supportInboundSecret || !same(given, "Bearer " + supportInboundSecret))
    return new Response(null, { status: 401 });
  const mail = body.safeParse(await req.json().catch(() => null));
  if (!mail.success) return NextResponse.json({ ok: false }, { status: 400 });
  const { token, messageId, from, text } = mail.data;
  const result = await takeReply({ token, id: messageId ?? "", from, text });
  // Only a failed save is worth another try. An unknown address will never work.
  return NextResponse.json({ ok: result !== "failed" }, { status: result === "failed" ? 503 : 200 });
}
