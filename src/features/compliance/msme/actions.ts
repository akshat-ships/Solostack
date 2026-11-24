"use server";

/** Records that the user drafted / copied / emailed an MSMED demand notice (Track 1.3). */

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSupabase } from "@/lib/supabase/server";

const schema = z.object({
  invoiceId: z.string().uuid(),
  how: z.enum(["copied", "email_opened", "downloaded"]),
  interest: z.number().min(0).max(1e12),
});

export async function logDemandNoticeAction(input: z.input<typeof schema>): Promise<{ ok: boolean }> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  // RLS: only an invoice in the caller's active org is visible.
  const { data: invoice } = await supabase
    .from("invoices")
    .select("id, invoice_number")
    .eq("id", parsed.data.invoiceId)
    .eq("msme_applicable", true)
    .maybeSingle();
  if (!invoice) return { ok: false };
  const inv = invoice as { id: string; invoice_number: string };

  await supabase.from("activity_events").insert({
    user_id: user.id,
    kind: "invoice_msme_notice",
    entity_type: "invoice",
    entity_id: inv.id,
    title: `MSMED Act demand notice prepared for ${inv.invoice_number}`,
    metadata: { how: parsed.data.how, interest: parsed.data.interest },
  } as never);

  revalidatePath(`/dashboard/invoices/${inv.id}`);
  return { ok: true };
}
