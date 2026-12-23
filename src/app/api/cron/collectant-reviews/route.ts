import { requireServerEnv } from "@/config/env";
import { reviewEnabledWorkspaces } from "@/features/collections/collectant-server";
import { recordCronRun } from "@/lib/cron/record";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!process.env.STACKIVO_COLLECTANT_SERVER_ORG_IDS?.trim()) return new Response(null, { status: 404 });
  const { cronSecret } = requireServerEnv();
  if (!cronSecret || req.headers.get("authorization") !== `Bearer ${cronSecret}`) return new Response(null, { status: 401 });
  const startedAtMs = Date.now();
  const totals = await reviewEnabledWorkspaces();
  await recordCronRun({ job: "collectant-reviews", status: totals.failed ? "error" : "ok", startedAtMs, detail: totals });
  return Response.json(totals, { status: totals.failed ? 503 : 200, headers: { "Cache-Control": "no-store" } });
}
