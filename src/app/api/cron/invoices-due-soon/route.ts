/**
 * invoices-due-soon cron — GET /api/cron/invoices-due-soon
 *
 * Both reminder crons now run the same engine (Track 2.2):
 * features/invoices/reminders/run.ts. It flips past-due invoices to
 * "overdue", and sends each client reminder on the seller's schedule
 * (default: 3 and 1 days before, 1, 7 and 14 days after), honouring the
 * "send reminders" setting and per-client / per-invoice pauses. Every step
 * has an idempotency key, so running both routes on the same day is safe —
 * the second run is a no-op. Two routes are kept so the existing external
 * scheduler and the admin cron monitor keep working unchanged.
 *
 * Authentication: `Authorization: Bearer <CRON_SECRET>`.
 */

import { NextResponse } from "next/server";
import { requireServerEnv } from "@/config/env";
import { log } from "@/lib/logger";
import { recordCronRun } from "@/lib/cron/record";
import { runInvoiceReminders } from "@/features/invoices/reminders/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const env = requireServerEnv();
  if (!env.cronSecret) {
    return new NextResponse("Not configured", { status: 404 });
  }
  const auth = req.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${env.cronSecret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const startedAtMs = Date.now();
  try {
    const result = await runInvoiceReminders();
    log.info("cron.invoices-due-soon.summary", result);
    await recordCronRun({ job: "invoices-due-soon", status: "ok", startedAtMs });
    return NextResponse.json({ ok: true, ...result, time: new Date().toISOString() });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.error("cron.invoices-due-soon.failed", { error: message });
    await recordCronRun({ job: "invoices-due-soon", status: "error", startedAtMs, error: message });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
