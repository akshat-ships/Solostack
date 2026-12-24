/** /help: ask Ivo, read an answer, or write to a person. */

import type { Metadata } from "next";
import { getServerSupabase } from "@/lib/supabase/server";
import { HelpHome } from "@/features/support/components/help-home";
import { SupportTicketForm } from "@/features/support/components/support-ticket-form";
import { listMyTickets } from "@/features/support/ticket-server";

export const metadata: Metadata = {
  title: "Help & support",
  description: "Get help with GST invoicing, payments, and your freelance workflow.",
};

export const dynamic = "force-dynamic";

export default async function HelpPage() {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <HelpHome
      tickets={user ? await listMyTickets() : null}
      form={
        <SupportTicketForm showContactFields={!user} initialEmail={user?.email ?? ""} channel="in_app" />
      }
    />
  );
}
