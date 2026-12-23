import "server-only";
import { ownerHasCustomBranding } from "@/features/billing/branding-check";
import { createSignedStorageUrl } from "@/features/profile/storage";
import { getAdminSupabase } from "@/lib/supabase/admin";

export interface PublicSender {
  name: string;
  /** Colour and logo come with the plan that includes custom branding, as on invoices. */
  accent: string | null;
  logoUrl: string | null;
}

/** Who a client-facing page is from. Callers reach the owner through a page token. */
export async function getPublicSender(ownerId: string): Promise<PublicSender> {
  const admin = getAdminSupabase();
  const [{ data }, branded] = await Promise.all([
    admin
      .from("user_profiles")
      .select(
        "business_name, company_name, legal_name, full_name, brand_color, logo_url, brand_icon_url",
      )
      .eq("id", ownerId)
      .maybeSingle(),
    ownerHasCustomBranding(ownerId),
  ]);
  const p = data as Record<
    | "business_name"
    | "company_name"
    | "legal_name"
    | "full_name"
    | "brand_color"
    | "logo_url"
    | "brand_icon_url",
    string | null
  > | null;
  const name = p?.business_name || p?.company_name || p?.legal_name || p?.full_name || "Your freelancer";
  if (!branded) return { name, accent: null, logoUrl: null };
  return {
    name,
    accent: p?.brand_color ?? null,
    logoUrl: await createSignedStorageUrl("branding-assets", p?.logo_url || p?.brand_icon_url, admin),
  };
}
