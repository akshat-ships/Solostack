import * as React from "react";
import { AppSidebar } from "./app-sidebar";
import { TopNav } from "./top-nav";
import { MobileNav } from "./mobile-nav";
import { MobileBottomNav } from "./mobile-bottom-nav";
import { PullToRefresh } from "./pull-to-refresh";
import { ProductFrame } from "@/features/products/product-frame";
import { AccountShortcuts } from "@/features/products/preferences";
import { loadShortcuts, saveShortcuts } from "@/features/products/shortcut-server";
import { FirstProduct } from "@/features/products/workspace-menu";
import { DashboardShellProviders } from "./dashboard-shell-providers";
import type { BusinessProfile } from "@/features/onboarding/types";
import type { CurrentSubscription } from "@/features/subscription/types";

/**
 * Dashboard shell — a Server Component.
 *
 * The outer flex layout, the `<main>` padding math, and the static grid
 * structure are all server-rendered. Interactive concerns are isolated to
 * small client islands:
 *
 *   - `DashboardShellProviders` — owns `ProfileProvider` + `MobileNavProvider` + `OrgProvider`.
 *   - `AppSidebar` — self-manages its collapsed state.
 *   - `TopNav`, `MobileNav`, `MobileBottomNav` — independent client components.
 *
 * Keeping the shell itself as RSC means any future server-rendered chrome
 * (e.g. a server-side breadcrumb resolved against the request URL) can
 * slot in without first crossing a client boundary.
 */
export async function DashboardShell({
  children,
  profile,
  subscription,
  currentOrgId,
  accountant = false,
  guest = false,
}: {
  children: React.ReactNode;
  profile: BusinessProfile;
  subscription: CurrentSubscription | null;
  currentOrgId: string;
  /** Read-only accountant in this org (Track 1.8): trimmed navigation. */
  accountant?: boolean;
  /** Invited to someone else's workspace, so the menu starts full instead of empty. */
  guest?: boolean;
}) {
  const scope = profile.userId + ":" + currentOrgId;
  const initial = accountant || !currentOrgId ? null : await loadShortcuts(profile.userId, currentOrgId);
  return (
    <DashboardShellProviders profile={profile} subscription={subscription} currentOrgId={currentOrgId}>
      <AccountShortcuts key={scope} scope={scope} initial={initial} persist={saveShortcuts} guest={guest}>
        {!accountant && <FirstProduct />}
        <div data-surface="workspace" className="flex min-h-[100dvh] w-full bg-background">
          <AppSidebar accountant={accountant} persona={profile.persona} />
          <MobileNav accountant={accountant} persona={profile.persona} />
          <div data-dashboard-content className="flex min-w-0 flex-1 flex-col">
            <TopNav
              accountant={accountant}
              aiUser={{
                name: profile.displayName || profile.fullName,
                businessName: profile.businessName,
              }}
            />
            <main
              className="flex-1"
              style={{
                // Reserve room on mobile for the fixed bottom nav (h-14) +
                // device safe-area inset so iOS home indicator never clips content.
                paddingBottom:
                  "calc(env(safe-area-inset-bottom, 0px) + var(--mobile-bottom-nav-h, 0px))",
              }}
            >
              {/* animate-page-enter: subtle lift+fade on every route render.
                GPU-only (transform + opacity). Collapsed to instant under
                prefers-reduced-motion via the global CSS rule. */}
              <div className="mx-auto w-full max-w-[90rem] px-4 py-5 md:px-8 md:pb-24 md:pt-4 motion-safe:animate-page-enter">
                <ProductFrame accountant={accountant}>{children}</ProductFrame>
              </div>
            </main>
          </div>
          <div className="stackivo-ai-rail hidden min-w-0 md:flex h-[100dvh] justify-end">
            <div id="stackivo-ai-panel-slot" className="flex h-full w-full" />
          </div>
          <PullToRefresh />
          {!accountant && <MobileBottomNav />}
        </div>
      </AccountShortcuts>
    </DashboardShellProviders>
  );
}
