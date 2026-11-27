import "server-only";
import { istDate } from "@/lib/ist-days";

/**
 * Server-side client persistence layer.
 *
 * All reads + writes go through the request-scoped Supabase client so RLS
 * enforces tenant isolation. We expose a small number of focused helpers
 * — UI layers should compose these rather than re-querying the table.
 */

import { getServerSupabase } from "@/lib/supabase/server";
import type { ClientRow } from "@/lib/supabase/types";
import { rpcClientInvoiceMetrics } from "@/lib/supabase/rpc";

/**
 * View-model exposed to UI code. Camel-cased + GST-aware.
 */
export interface ClientRecord {
  id: string;
  fullName: string;
  businessName: string | null;
  email: string | null;
  phone: string | null;
  country: string;
  currency: string;
  locale: string | null;
  isForeign: boolean;
  gstRegistered: boolean;
  gstin: string | null;
  stateCode: string | null;
  billingAddress: string | null;
  notes: string | null;
  /** Client deducts TDS from payments (Track 1.2). */
  tdsApplicable: boolean;
  tdsKind: "professional" | "technical";
  tdsRateOverride: number | null;
  /** Reminders paused for all this client's invoices (Track 2.2). */
  remindersPaused: boolean;
  /** Auto-created from a lead form and awaiting manual detail verification. */
  needsReview: boolean;
  createdAt: string;
  updatedAt: string;
}

export function mapClientRow(row: ClientRow): ClientRecord {
  const intl = row as unknown as {
    country?: string | null;
    currency?: string | null;
    locale?: string | null;
    is_foreign?: boolean | null;
  };
  return {
    id: row.id,
    fullName: row.full_name,
    businessName: row.business_name ?? row.company_name,
    email: row.email,
    phone: row.phone,
    country: intl.country ?? "IN",
    currency: intl.currency ?? "INR",
    locale: intl.locale ?? null,
    isForeign: intl.is_foreign ?? false,
    gstRegistered: row.gst_registered,
    gstin: row.gst_number,
    stateCode: row.state_code,
    billingAddress: row.billing_address ?? row.address,
    notes: row.notes,
    tdsApplicable: row.tds_applicable ?? false,
    tdsKind: row.tds_kind ?? "professional",
    tdsRateOverride: row.tds_rate_override == null ? null : Number(row.tds_rate_override),
    remindersPaused: row.reminders_paused ?? false,
    needsReview:
      (row as unknown as { needs_review?: boolean }).needs_review ?? false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface ListClientsOptions {
  search?: string;
  /** Hard cap to keep payloads bounded. Defaults to 200. */
  limit?: number;
}

/**
 * List the authenticated user's clients, newest first. `search` matches on
 * full_name / business_name / email (case-insensitive substring).
 */
export async function listClients(
  options: ListClientsOptions = {},
): Promise<ClientRecord[]> {
  const supabase = await getServerSupabase();
  let query = supabase
    .from("clients")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(options.limit ?? 200);

  if (options.search && options.search.trim().length > 0) {
    const term = options.search.trim().replace(/[%,]/g, "");
    query = query.or(
      `full_name.ilike.%${term}%,business_name.ilike.%${term}%,email.ilike.%${term}%`,
    );
  }

  const { data, error } = await query;
  if (error || !data) return [];
  return (data as unknown as ClientRow[]).map(mapClientRow);
}

/**
 * Fetch a single client owned by the authenticated user. Returns null if
 * the row doesn't exist or RLS blocks access.
 */
export async function getClient(id: string): Promise<ClientRecord | null> {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("clients")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  return mapClientRow(data as unknown as ClientRow);
}

/**
 * Per-client rollup for the profile page: what they've paid, plus what's
 * still open and how much of that is past due (IST calendar days).
 */
export async function getClientInvoiceMetrics(clientId: string): Promise<{
  invoiceCount: number;
  paidTotal: number;
  outstandingTotal: number;
  overdueTotal: number;
  overdueCount: number;
}> {
  const supabase = await getServerSupabase();
  // Paid count+sum is delegated to Postgres via `client_invoice_metrics`
  // (migration 0016, security invoker so RLS still applies).
  const [rows, { data: open }] = await Promise.all([
    rpcClientInvoiceMetrics(supabase, { p_client_id: clientId }),
    supabase
      .from("invoices")
      .select("total_amount, due_date")
      .eq("client_id", clientId)
      .in("status", ["sent", "viewed", "overdue", "partially_paid"]),
  ]);
  const row = rows[0];
  const today = istDate();
  let outstandingTotal = 0;
  let overdueTotal = 0;
  let overdueCount = 0;
  for (const inv of (open ?? []) as Array<{ total_amount: number | string | null; due_date: string | null }>) {
    const amount = Number(inv.total_amount ?? 0);
    outstandingTotal += amount;
    if (inv.due_date && inv.due_date < today) {
      overdueTotal += amount;
      overdueCount += 1;
    }
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    invoiceCount: Number(row?.invoice_count ?? 0),
    paidTotal: round(Number(row?.paid_total ?? 0)),
    outstandingTotal: round(outstandingTotal),
    overdueTotal: round(overdueTotal),
    overdueCount,
  };
}

/**
 * Aggregations for dashboard tiles. Cheap because RLS bounds the row count
 * to the user's own data.
 */
export async function getClientAggregates(): Promise<{
  total: number;
  gstClients: number;
  recent: ClientRecord[];
}> {
  const supabase = await getServerSupabase();
  const [{ count: total }, { count: gstClients }, { data: recentRows }] =
    await Promise.all([
      supabase.from("clients").select("id", { count: "exact", head: true }),
      supabase
        .from("clients")
        .select("id", { count: "exact", head: true })
        .eq("gst_registered", true),
      supabase
        .from("clients")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

  return {
    total: total ?? 0,
    gstClients: gstClients ?? 0,
    recent: ((recentRows as unknown as ClientRow[]) ?? []).map(mapClientRow),
  };
}
