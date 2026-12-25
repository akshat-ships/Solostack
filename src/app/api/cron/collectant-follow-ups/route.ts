import { requireServerEnv } from "@/config/env";
import { autopilotOn, runDueCases } from "@/features/deals/run-server";
import { recordCronRun } from "@/lib/cron/record";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Sends the follow-ups that are due. Answers 404 until automatic emails are switched on. */
export async function GET(req: Request) {
  if (!autopilotOn()) return new Response(null, { status: 404 });
  const { cronSecret } = requireServerEnv();
  if (!cronSecret || req.headers.get("authorization") !== `Bearer ${cronSecret}`)
    return new Response(null, { status: 401 });
  const startedAtMs = Date.now();
  const totals = await runDueCases();
  await recordCronRun({
    job: "collectant-follow-ups",
    status: totals.failed ? "error" : "ok",
    startedAtMs,
    detail: totals,
  });
  return Response.json(totals, {
    status: totals.failed ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
