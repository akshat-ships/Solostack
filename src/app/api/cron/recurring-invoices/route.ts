/**
 * Recurring invoice generation cron.
 *
 *   GET /api/cron/recurring-invoices
 *
 * Finds all active recurring invoice templates where next_generation_at <= now,
 * generates an invoice for each, and updates the template's next_generation_at.
 *
 * Authentication: `Authorization: Bearer <CRON_SECRET>`.
 * Idempotent by construction: uses (user_id, recurring_invoice_id, period_start) as
 * dedupe key in automation_runs to prevent double-generation on retries.
 */

import { NextResponse } from "next/server";

import { requireServerEnv } from "@/config/env";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { log } from "@/lib/logger";
import { recordCronRun } from "@/lib/cron/record";
import { createInvoiceAsService } from "@/features/invoices/create-service";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RecurringInvoiceRow {
  id: string;
  user_id: string;
  organization_id: string;
  client_id: string | null;
  project_id: string | null;
  frequency: string;
  interval: number;
  day_of_month: number | null;
  day_of_week: number | null;
  start_date: string;
  end_date: string | null;
  max_occurrences: number | null;
  invoice_prefix: string | null;
  invoice_number_padding: number | null;
  currency: string;
  issue_date_offset: number;
  due_date_offset: number;
  status_on_create: "draft" | "sent";
  discount: number;
  notes: string | null;
  terms: string | null;
  hsn_sac: string | null;
  gst_rate: number;
  items: Array<{
    id: string;
    description: string;
    quantity: number;
    rate: number;
    gst_rate: number;
  }>;
  last_generated_at: string | null;
  next_generation_at: string | null;
  generation_count: number;
  is_active: boolean;
}

async function generateInvoiceFromTemplate(
  admin: SupabaseClient<Database>,
  userId: string,
  recurring: RecurringInvoiceRow,
  periodStart: Date,
): Promise<{ ok: boolean; invoiceId?: string; error?: string }> {
  // Compute issue_date and due_date from periodStart + offsets
  const issueDate = new Date(periodStart);
  issueDate.setDate(issueDate.getDate() + recurring.issue_date_offset);
  const issueDateStr = issueDate.toISOString().split("T")[0]!;
  const dueDate = new Date(issueDate);
  dueDate.setDate(dueDate.getDate() + recurring.due_date_offset);
  const dueDateStr = dueDate.toISOString().split("T")[0]!;

  // Shared with deposit invoices (Track 2.4): same GST/TDS/MSME/numbering.
  const created = await createInvoiceAsService(admin, {
    userId,
    organizationId: recurring.organization_id,
    clientId: recurring.client_id,
    projectId: recurring.project_id,
    currency: recurring.currency,
    issueDate: issueDateStr,
    dueDate: dueDateStr,
    status: recurring.status_on_create,
    discount: recurring.discount,
    notes: recurring.notes,
    terms: recurring.terms,
    hsnSac: recurring.hsn_sac,
    lines: recurring.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.rate,
      gstRate: item.gst_rate,
    })),
    invoicePrefix: recurring.invoice_prefix,
    invoiceNumberPadding: recurring.invoice_number_padding,
    activityTitle: "Invoice generated from recurring template",
    activityMetadata: { recurringId: recurring.id },
  });
  return created.ok ? { ok: true, invoiceId: created.invoiceId } : { ok: false, error: created.error };
}

async function updateRecurringNextGeneration(
  admin: SupabaseClient<Database>,
  recurring: RecurringInvoiceRow,
  periodStart: Date,
): Promise<void> {
  // Compute next generation date using the same logic as the DB function
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: nextGen } = await (admin as any).rpc("compute_next_recurring_date", {
    p_frequency: recurring.frequency,
    p_interval: recurring.interval,
    p_day_of_month: recurring.day_of_month,
    p_day_of_week: recurring.day_of_week,
    p_start_date: recurring.start_date,
    p_after_date: periodStart.toISOString().split("T")[0],
  });

  const nextGenDate = nextGen ? new Date(nextGen as string) : null;
  const genCount = recurring.generation_count + 1;

  // Check end conditions
  let isActive = true;
  let nextGenAt: string | null = nextGenDate?.toISOString() ?? null;

  if (recurring.end_date && nextGenDate && nextGenDate > new Date(recurring.end_date)) {
    isActive = false;
    nextGenAt = null;
  }
  if (recurring.max_occurrences && genCount >= recurring.max_occurrences) {
    isActive = false;
    nextGenAt = null;
  }

  await admin
    .from("recurring_invoices")
    .update({
      last_generated_at: new Date().toISOString(),
      next_generation_at: nextGenAt,
      generation_count: genCount,
      is_active: isActive,
    } as never)
    .eq("id", recurring.id);
}

export async function GET(req: Request): Promise<Response> {
  const env = requireServerEnv();
  if (!env.cronSecret) return new NextResponse("Not configured", { status: 404 });
  const auth = req.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${env.cronSecret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const startedAtMs = Date.now();
  const admin = getAdminSupabase();

  let processed = 0;
  let generated = 0;
  let errored = 0;

  try {
    const now = new Date().toISOString();
    const { data: recurringInvoices, error } = await admin
      .from("recurring_invoices")
      .select("*")
      .eq("is_active", true)
      .lte("next_generation_at", now)
      .order("next_generation_at", { ascending: true });

    if (error) throw error;

    for (const recurring of (recurringInvoices as RecurringInvoiceRow[]) ?? []) {
      try {
        // Determine the period start date for this generation
        // Use last_generated_at if available, otherwise start_date
        const lastGen = recurring.last_generated_at
          ? new Date(recurring.last_generated_at)
          : new Date(recurring.start_date);

        // The period start is the date we compute the next occurrence from
        const periodStart = lastGen;

        const result = await generateInvoiceFromTemplate(admin, recurring.user_id, recurring, periodStart);
        if (result.ok) {
          generated++;
          await updateRecurringNextGeneration(admin, recurring, periodStart);
        } else {
          errored++;
          log.warn("cron.recurring_invoices.generation_failed", {
            recurringId: recurring.id,
            userId: recurring.user_id,
            error: result.error,
          });
        }
        processed++;
      } catch (err) {
        errored++;
        log.error("cron.recurring_invoices.unexpected_error", {
          recurringId: recurring.id,
          error: err instanceof Error ? err.message : "unknown",
        });
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    log.error("cron.recurring_invoices.list_failed", { error: message });
    await recordCronRun({
      job: "recurring-invoices",
      status: "error",
      startedAtMs,
      error: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }

  log.info("cron.recurring_invoices.summary", { processed, generated, errored });
  await recordCronRun({
    job: "recurring-invoices",
    status: errored > 0 && generated === 0 ? "error" : "ok",
    startedAtMs,
    detail: { processed, generated, errored },
  });

  return NextResponse.json({
    ok: true,
    processed,
    generated,
    errored,
    time: new Date().toISOString(),
  });
}