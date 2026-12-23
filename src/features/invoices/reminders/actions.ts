"use server";

/** Reminder controls (Track 2.2). */

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getServerSupabase } from "@/lib/supabase/server";
import { asOrgClient } from "@/lib/supabase/org-client";
import { getCurrentOrgRole } from "@/features/organizations/server-context";
import { normalizeOffsets } from "./engine";
import { whatsappReminderUrl } from "./whatsapp";
import { sendReminderNow } from "./run";

export type ReminderActionResult = { ok: true; message: string } | { ok: false; error: string };

async function canWrite(): Promise<boolean> {
  const role = await getCurrentOrgRole();
  return role === "owner" || role === "admin" || role === "member";
}

/** Pause/resume reminders for one invoice (RLS-scoped update). */
export async function setInvoiceRemindersPausedAction(invoiceId: string, paused: boolean): Promise<ReminderActionResult> {
  if (!z.string().uuid().safeParse(invoiceId).success) return { ok: false, error: "Invalid invoice." };
  if (!(await canWrite())) return { ok: false, error: "You can't change this invoice." };
  const supabase = asOrgClient(await getServerSupabase());
  const { data, error } = await supabase
    .from("invoices")
    .update({ reminders_paused: paused } as never)
    .eq("id", invoiceId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "Couldn't update reminders." };
  revalidatePath(`/dashboard/invoices/${invoiceId}`);
  return { ok: true, message: paused ? "Reminders paused for this invoice." : "Reminders back on." };
}

/** Pause/resume reminders for every invoice of a client. */
export async function setClientRemindersPausedAction(clientId: string, paused: boolean): Promise<ReminderActionResult> {
  if (!z.string().uuid().safeParse(clientId).success) return { ok: false, error: "Invalid client." };
  if (!(await canWrite())) return { ok: false, error: "You can't change this client." };
  const supabase = asOrgClient(await getServerSupabase());
  const { data, error } = await supabase
    .from("clients")
    .update({ reminders_paused: paused } as never)
    .eq("id", clientId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "Couldn't update reminders." };
  revalidatePath(`/dashboard/clients/${clientId}`);
  revalidatePath("/dashboard/invoices");
  return { ok: true, message: paused ? "Reminders paused for this client." : "Reminders back on for this client." };
}

/** Send a reminder email right now (max one per invoice per day). */
export async function sendReminderNowAction(invoiceId: string): Promise<ReminderActionResult> {
  if (!z.string().uuid().safeParse(invoiceId).success) return { ok: false, error: "Invalid invoice." };
  if (!(await canWrite())) return { ok: false, error: "You can't send reminders here." };
  // RLS check that the invoice is in the caller's active org.
  const supabase = asOrgClient(await getServerSupabase());
  const { data } = await supabase.from("invoices").select("id").eq("id", invoiceId).maybeSingle();
  if (!data) return { ok: false, error: "Invoice not found." };
  const res = await sendReminderNow(invoiceId);
  if (!res.ok) return res;
  revalidatePath(`/dashboard/invoices/${invoiceId}`);
  return { ok: true, message: "Reminder sent." };
}

/** Record that the user opened a WhatsApp reminder (for the history). */
export async function logWhatsappReminderAction(invoiceId: string): Promise<void> {
  if (!z.string().uuid().safeParse(invoiceId).success) return;
  const raw = await getServerSupabase();
  const {
    data: { user },
  } = await raw.auth.getUser();
  if (!user) return;
  const supabase = asOrgClient(raw);
  const { data } = await supabase.from("invoices").select("id, invoice_number").eq("id", invoiceId).maybeSingle();
  if (!data) return;
  await raw.from("activity_events").insert({
    user_id: user.id,
    kind: "invoice_reminder_whatsapp",
    entity_type: "invoice",
    entity_id: invoiceId,
    title: `WhatsApp reminder opened for ${(data as { invoice_number: string }).invoice_number}`,
  } as never);
  revalidatePath(`/dashboard/invoices/${invoiceId}`);
}

const scheduleSchema = z.object({ offsets: z.array(z.number().int()).max(8) });

/** Save the seller's reminder schedule (own profile). */
export async function saveReminderScheduleAction(offsets: number[]): Promise<ReminderActionResult> {
  const parsed = scheduleSchema.safeParse({ offsets });
  if (!parsed.success) return { ok: false, error: "Pick up to 8 reminder days." };
  const clean = normalizeOffsets(parsed.data.offsets);
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const { error } = await supabase.from("user_profiles").update({ reminder_offsets: clean } as never).eq("id", user.id);
  if (error) return { ok: false, error: "Couldn't save the schedule." };
  revalidatePath("/dashboard/settings/invoice");
  return { ok: true, message: clean.length ? "Reminder schedule saved." : "Automatic reminders turned off (no days selected)." };
}

export async function prepareWhatsappReminderAction(invoiceId: string) {
  if (!z.string().uuid().safeParse(invoiceId).success) return null;
  const url = await whatsappReminderUrl(invoiceId);
  if (url) await logWhatsappReminderAction(invoiceId);
  return url;
}
