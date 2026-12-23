import type { Metadata } from "next";
import { DataAndConsent } from "@/features/settings/components/data-and-consent";
import { getServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your data and consent" };

export default async function DataSettingsPage() {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Row level security lets people read their own consent rows only.
  const { data } = user
    ? await supabase
        .from("user_consents")
        .select("terms_version, created_at")
        .eq("user_id", user.id)
        .in("kind", ["signup", "terms_reaccept"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };
  const row = data as { terms_version: string; created_at: string } | null;
  return <DataAndConsent consent={row && { version: row.terms_version, at: row.created_at }} />;
}
