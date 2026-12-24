"use client";

import Link from "next/link";
import { StackivoMark } from "@/components/brand/stackivo-logo";
import { Plus } from "lucide-react";
import { useProductMenu, useVisiting } from "@/features/products/workspace-menu";
import { ACCOUNTANT_NAV_HREFS } from "@/features/organizations/accountant-access";
import { useProfile } from "@/features/profile/context";
import { getDisplayName } from "@/features/profile/utils";
import { primaryNav, secondaryNav, type NavPersona } from "@/constants/navigation";
import { cn } from "@/lib/utils";
import { SidebarNav } from "./sidebar-nav";

/** Shared by the desktop sidebar and the mobile drawer. */
export function SidebarBrand({
  collapsed,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { profile } = useProfile();
  const workspace =
    profile?.businessName?.trim() || profile?.legalName?.trim() || getDisplayName(profile);
  return (
    <Link
      href="/dashboard"
      onClick={onNavigate}
      aria-label="Stackivo home"
      className={cn(
        "mb-4 flex min-h-11 items-center gap-3 rounded-lg px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        collapsed && "justify-center px-0",
      )}
    >
      <StackivoMark className="size-8 shrink-0" />
      {!collapsed && (
        <span className="min-w-0">
          <span className="block font-display text-base font-bold leading-tight tracking-tight text-sidebar-accent-foreground">
            Stackivo
          </span>
          {workspace && <span className="block truncate text-xs text-sidebar-muted">{workspace}</span>}
        </span>
      )}
    </Link>
  );
}

export function SidebarMenu({
  accountant = false,
  persona = null,
  collapsed,
  onNavigate,
}: {
  accountant?: boolean;
  persona?: NavPersona;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { groups, home, library } = useProductMenu(persona);
  const { visiting, pending, keep } = useVisiting();
  const shared = { collapsed, onNavigate };
  // Accountants (Track 1.8) see only the money side.
  const shown = accountant
    ? [
        {
          label: "Accounts",
          items: primaryNav.filter((i) => ACCOUNTANT_NAV_HREFS.has(i.href)),
        },
      ]
    : groups;
  return (
    <>
      <nav
        aria-label="Main"
        className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-1 pb-4 [scrollbar-width:thin]"
      >
        {!accountant && <SidebarNav items={[{ ...home, title: "Home" }]} {...shared} />}
        {shown.map((group) => (
          <section key={group.label} aria-label={group.label}>
            {!collapsed && (
              <h2 className="px-3 pb-1 text-xs font-medium text-sidebar-muted">{group.label}</h2>
            )}
            <SidebarNav items={group.items} {...shared} />
          </section>
        ))}
        {visiting && !accountant && !collapsed && (
          <button
            type="button"
            disabled={pending}
            onClick={keep}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-dashed border-sidebar-border px-3 py-2 text-left text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus aria-hidden className="size-4 shrink-0" />
            Keep {visiting.name} in your menu
          </button>
        )}
      </nav>
      <nav aria-label="Account" className="border-t border-sidebar-border pt-2">
        <SidebarNav items={accountant ? secondaryNav : [library, ...secondaryNav]} {...shared} />
      </nav>
    </>
  );
}
