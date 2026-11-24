"use server";

/**
 * TDS certificate tracking (Track 1.2).
 *
 * When a client deducts TDS they must issue a Form 16A certificate. The
 * freelancer needs it (or the 26AS / AIS entry) to claim the credit, so we
 * track whether it has arrived per invoice.
 */

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSupabase } from "@/lib/supabase/server";

export type TdsCertificateResult = { ok: true } | { ok: false; error: string };

const schema = z.object({
  invoiceId: z.string().uuid("Invalid invoice."),
  received: z.enum(["true", "false"]),
  reference: z.string().trim().max(120).optional(),
});

export async function setTdsCertificateAction(
  _prev: TdsCertificateResult | undefined,
  formData: FormData,
): Promise<TdsCertificateResult> {
  const parsed = schema.safeParse({
    invoiceId: formData.get("invoiceId"),
    received: formData.get("received"),
    reference: formData.get("reference") || undefined,
  });
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };

  // RLS scopes this to the caller's org; the filter on TDS keeps the status
  // from being set on invoices with no TDS at all.
  const received = parsed.data.received === "true";
  const { data, error } = await supabase
    .from("invoices")
    .update({
      tds_certificate_status: received ? "received" : "pending",
      tds_certificate_ref: received ? (parsed.data.reference ?? null) : null,
      tds_certificate_received_at: received ? new Date().toISOString() : null,
    } as never)
    .eq("id", parsed.data.invoiceId)
    .or("tds_applicable.eq.true,tds_deducted_amount.gt.0")
    .select("id");
  if (error) return { ok: false, error: "Could not update the certificate status." };
  if (!data || data.length === 0) return { ok: false, error: "This invoice has no TDS to track." };

  revalidatePath(`/dashboard/invoices/${parsed.data.invoiceId}`);
  revalidatePath("/dashboard/invoices/tds");
  return { ok: true };
}
