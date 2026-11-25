import type { Metadata } from "next";
import { getServerSupabase } from "@/lib/supabase/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { createSignedStorageUrl } from "@/features/profile/storage";
import { resolveWhiteLabel } from "@/features/white-label/server";

/**
 * Track 3: a Business workspace's portal uses the freelancer's name and
 * favicon in the browser tab and home-screen app, instead of Stackivo's.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await getServerSupabase();
  // RLS: only a member of this portal gets anything back.
  const { data } = await supabase.from("portals").select("owner_user_id, organization_id").eq("id", id).maybeSingle();
  const portal = data as { owner_user_id: string; organization_id: string | null } | null;
  if (!portal || !(await resolveWhiteLabel(portal.owner_user_id, portal.organization_id))) return {};

  const admin = getAdminSupabase();
  const { data: owner } = await admin
    .from("user_profiles")
    .select("business_name, legal_name, full_name, brand_icon_url, logo_url")
    .eq("id", portal.owner_user_id)
    .maybeSingle();
  const o = owner as { business_name?: string | null; legal_name?: string | null; full_name?: string | null; brand_icon_url?: string | null; logo_url?: string | null } | null;
  const name = o?.business_name || o?.legal_name || o?.full_name || "Client portal";
  const icon = await createSignedStorageUrl("branding-assets", o?.brand_icon_url || o?.logo_url, admin);
  return {
    title: { template: `%s · ${name}`, default: `${name} · Client portal` },
    applicationName: `${name} Portal`,
    appleWebApp: { capable: true, title: name, statusBarStyle: "black-translucent" },
    ...(icon ? { icons: { icon: [{ url: icon }], apple: [{ url: icon }] } } : {}),
  };
}

export default function PortalIdLayout({ children }: { children: React.ReactNode }) {
  return children;
}
