"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSupabase } from "@/lib/supabase/server";

const schema = z.enum(["monthly", "quarterly"]);

/** Save how the user files GST returns (drives the due dates on the compliance page). */
export async function setGstFilingFrequencyAction(formData: FormData): Promise<void> {
  const parsed = schema.safeParse(formData.get("frequency"));
  if (!parsed.success) return;
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("user_profiles").update({ gst_filing_frequency: parsed.data } as never).eq("id", user.id);
  revalidatePath("/dashboard/compliance");
}
