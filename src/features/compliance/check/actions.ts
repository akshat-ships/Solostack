"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getCurrentOrganizationId, getCurrentOrgRole } from "@/features/organizations/server-context";

const schema = z.enum(["monthly", "quarterly"]);

/**
 * Save how the business files GST returns (drives the due dates on the
 * compliance page). Stored on the org owner's profile; the owner, an admin or
 * the business's accountant (Track 1.8) may set it.
 */
export async function setGstFilingFrequencyAction(formData: FormData): Promise<void> {
  const parsed = schema.safeParse(formData.get("frequency"));
  if (!parsed.success) return;
  const role = await getCurrentOrgRole();
  if (role !== "owner" && role !== "admin" && role !== "accountant") return;
  const orgId = await getCurrentOrganizationId();
  if (!orgId) return;
  const admin = getAdminSupabase();
  const { data: org } = await admin.from("organizations").select("owner_user_id").eq("id", orgId).maybeSingle();
  const ownerId = (org as { owner_user_id?: string } | null)?.owner_user_id;
  if (!ownerId) return;
  await admin.from("user_profiles").update({ gst_filing_frequency: parsed.data } as never).eq("id", ownerId);
  revalidatePath("/dashboard/compliance");
}
