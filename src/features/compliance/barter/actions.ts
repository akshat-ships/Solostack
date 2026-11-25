"use server";

/** Barter log writes (Track 1.7). RLS: owner/admin/member of the active org. */

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";

export type BarterActionResult = { ok: true; message?: string } | { ok: false; error: string };

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");

const schema = z.object({
  id: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  brandName: z.string().trim().min(1, "Who gave it?").max(160),
  receivedOn: isoDate,
  kind: z.enum(["product", "service", "travel", "voucher", "event", "other"]),
  description: z.string().trim().min(1, "What did you get?").max(500),
  deliverables: z.string().trim().max(1000).optional(),
  fairValue: z.coerce.number().min(0).max(1e10),
  kept: z.enum(["true", "false"]).transform((v) => v === "true"),
  returnedOn: isoDate.optional(),
  tdsAmount: z.coerce.number().min(0).max(1e10).default(0),
  notes: z.string().trim().max(1000).optional(),
});

export async function saveBarterAction(
  _prev: BarterActionResult | undefined,
  formData: FormData,
): Promise<BarterActionResult> {
  const get = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" && v.trim() !== "" ? v : undefined;
  };
  const parsed = schema.safeParse({
    id: get("id"),
    clientId: get("clientId"),
    brandName: get("brandName"),
    receivedOn: get("receivedOn"),
    kind: get("kind") ?? "product",
    description: get("description"),
    deliverables: get("deliverables"),
    fairValue: get("fairValue"),
    kept: get("kept") ?? "true",
    returnedOn: get("returnedOn"),
    tdsAmount: get("tdsAmount") ?? 0,
    notes: get("notes"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form." };

  const raw = await getServerSupabase();
  const {
    data: { user },
  } = await raw.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const supabase = asOrgClient(raw);
  const d = parsed.data;
  const row = {
    client_id: d.clientId ?? null,
    brand_name: d.brandName,
    received_on: d.receivedOn,
    kind: d.kind,
    description: d.description,
    deliverables: d.deliverables ?? null,
    fair_value: d.fairValue,
    kept: d.kept,
    returned_on: d.kept ? null : (d.returnedOn ?? null),
    tds_amount: d.tdsAmount,
    notes: d.notes ?? null,
  };

  const { error } = d.id
    ? await supabase.from("barter_deals").update(row as never).eq("id", d.id)
    : await supabase.from("barter_deals").insert({ ...row, user_id: user.id } as never);
  if (error) return { ok: false, error: "Couldn't save. You may not have permission in this workspace." };

  revalidatePath("/dashboard/compliance/barter");
  revalidatePath("/dashboard/compliance");
  return { ok: true, message: d.id ? "Updated" : "Added to your barter log" };
}

export async function deleteBarterAction(formData: FormData): Promise<void> {
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = asOrgClient(await getServerSupabase());
  await supabase.from("barter_deals").delete().eq("id", id.data);
  revalidatePath("/dashboard/compliance/barter");
  revalidatePath("/dashboard/compliance");
}
