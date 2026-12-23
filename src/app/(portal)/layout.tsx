import * as React from "react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";
import { AUTH_LOGIN_ROUTE } from "@/features/auth/routes";
import { LogOut, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { logoutAction } from "@/features/auth/actions";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { createSignedStorageUrl } from "@/features/profile/storage";
import { clientThemeVars } from "@/features/share/client-theme";
import { cn } from "@/lib/utils";
import { resolveWhiteLabel } from "@/features/white-label/server";

function portalIdFromPath(path: string): string | null {
  const match = path.match(/^\/portal\/([^/?#]+)/);
  const id = match?.[1];
  return id && id !== "accept" ? decodeURIComponent(id) : null;
}

export const metadata: Metadata = {
  applicationName: "Stackivo Portal",
  manifest: "/portal.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Portal",
    statusBarStyle: "black-translucent",
  },
  other: {
    "apple-mobile-web-app-title": "Portal",
    "mobile-web-app-capable": "yes",
    "apple-mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

/**
 * Layout for the client-facing Client Portal area at `/portal/*`.
 *
 * This is a stripped-down workspace shell: no app sidebar, no
 * Stackivo-internal navigation. Just a simple header so the recipient
 * client knows where they are and can sign out. Branding follows the
 * portal's `brand_color` per-page.
 *
 * Auth: every route under here requires a Supabase session. Unauthed
 * users get redirected to the login page with `?next=` so they bounce
 * back here AT THE SAME URL after signing in (so a deep link to a
 * specific portal or invitation token survives the auth round-trip).
 */
export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const reqHeaders = await headers();
  // x-pathname is set by our middleware on every request. `next-url` only
  // exists on client-side navigations, so on a direct load (the link in the
  // invite email) it was missing: the top bar fell back to "Portal / PORTAL"
  // and a signed-out client was sent to /portal instead of their portal.
  const fromHeader =
    reqHeaders.get("x-pathname") ??
    reqHeaders.get("next-url") ??
    reqHeaders.get("x-invoke-path") ??
    "/portal";
  if (!user) {
    if (fromHeader === "/portal/accept" || fromHeader.startsWith("/portal/accept?")) {
      return (
        <div className="flex min-h-svh flex-col bg-muted/20 text-foreground">
          <main
            className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-6 sm:px-6 sm:py-10"
            style={{
              paddingBottom: "max(env(safe-area-inset-bottom, 0px), 2rem)",
            }}
          >
            {children}
          </main>
        </div>
      );
    }
    // Preserve the exact requested URL so the user comes back here after
    // signing in. Previously we redirected everyone to /portal which
    // dropped the invitation token + specific portal ID, forcing the
    // client to find their way again.
    redirect(`${AUTH_LOGIN_ROUTE}?next=${encodeURIComponent(fromHeader)}`);
  }

  const activePortalId = portalIdFromPath(fromHeader);
  let topBarTitle = "Client portals";
  let topBarSubtitle: string | null = null;
  let topBarLogo: string | null = null;
  let brandColor: string | null = null;
  if (activePortalId) {
    // RLS: only portals this user is a member of.
    const { data: portalRow } = await supabase
      .from("portals")
      .select("name, brand_color, owner_user_id, organization_id, clients(full_name, business_name)")
      .eq("id", activePortalId)
      .maybeSingle();
    const portal = portalRow as
      | {
          name: string;
          brand_color: string | null;
          owner_user_id: string;
          organization_id: string | null;
          clients:
            | { full_name: string | null; business_name: string | null }
            | Array<{ full_name: string | null; business_name: string | null }>
            | null;
        }
      | null;
    const client = Array.isArray(portal?.clients)
      ? portal?.clients[0]
      : portal?.clients;
    topBarTitle =
      portal?.name ??
      client?.business_name ??
      client?.full_name ??
      topBarTitle;
    if (portal) topBarSubtitle = "Client portal";
    brandColor = portal?.brand_color ?? null;
    // Track 3: a Business workspace's portal carries the freelancer's own brand.
    if (portal && (await resolveWhiteLabel(portal.owner_user_id, portal.organization_id))) {
      const admin = getAdminSupabase();
      const { data: owner } = await admin
        .from("user_profiles")
        .select("business_name, legal_name, full_name, logo_url, brand_icon_url")
        .eq("id", portal.owner_user_id)
        .maybeSingle();
      const o = owner as { business_name?: string | null; legal_name?: string | null; full_name?: string | null; logo_url?: string | null; brand_icon_url?: string | null } | null;
      topBarTitle = o?.business_name || o?.legal_name || o?.full_name || topBarTitle;
      topBarSubtitle = "Client portal";
      topBarLogo = await createSignedStorageUrl("branding-assets", o?.brand_icon_url || o?.logo_url, admin);
    }
  }

  return (
    <div
      className={cn("flex min-h-svh flex-col bg-background text-foreground", brandColor && "client-theme")}
      style={brandColor ? clientThemeVars(brandColor) : undefined}
    >
      <header
        className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur-md"
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            href="/portal"
            className="flex min-w-0 items-center gap-2 text-sm font-semibold tracking-tight"
          >
            {topBarLogo ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
              <img src={topBarLogo} alt="" className="h-7 w-7 shrink-0 rounded-lg object-contain" />
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Workflow className="h-4 w-4" />
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate leading-tight">{topBarTitle}</span>
              {topBarSubtitle ? (
                <span className="block text-xs leading-tight text-muted-foreground">{topBarSubtitle}</span>
              ) : null}
            </span>
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="hidden max-w-[160px] truncate text-xs text-muted-foreground md:inline">
              {user.email}
            </span>
            <ThemeToggle />
            <form action={logoutAction}>
              <Button type="submit" size="sm" variant="ghost">
                <LogOut />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
        style={{
          paddingBottom: "max(env(safe-area-inset-bottom, 0px), 2rem)",
        }}
      >
        {children}
      </main>
    </div>
  );
}
