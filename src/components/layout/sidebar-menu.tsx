"use client";

import Link from "next/link";
import { StackivoMark } from "@/components/brand/stackivo-logo";
import { ArrowUpRight, ChevronsUpDown, LayoutGrid, Plus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Product } from "@/features/products/catalog";
import { ProductGlyph } from "@/features/products/mark";
import type { PageGroup } from "@/features/products/pages";
import { useProductMenu, useVisiting } from "@/features/products/workspace-menu";
import { ACCOUNTANT_NAV_HREFS } from "@/features/organizations/accountant-access";
import { useProfile } from "@/features/profile/context";
import { getDisplayName } from "@/features/profile/utils";
import { primaryNav, secondaryNav, type NavItem, type NavPersona } from "@/constants/navigation";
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
      className={cn(brand, collapsed && "justify-center px-0")}
    >
      <StackivoMark className="size-8 shrink-0" />
      {!collapsed && (
        <span className="min-w-0">
          <span className={brandName}>Stackivo</span>
          {workspace && <span className="block truncate text-xs text-sidebar-muted">{workspace}</span>}
        </span>
      )}
    </Link>
  );
}

const brand =
  "mb-4 flex min-h-11 items-center gap-3 rounded-lg px-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const brandName =
  "block truncate font-display text-base font-bold leading-tight tracking-tight text-sidebar-accent-foreground";

/** The open product's name, and the way to the others. */
function ProductSwitcher({
  product,
  others,
  collapsed,
  onNavigate,
}: {
  product: Product;
  others: NavItem[];
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const row = (href: string, title: string, icon: React.ReactNode) => (
    <DropdownMenuItem asChild key={href} className="min-h-11 gap-3">
      <Link href={href} onClick={onNavigate}>
        {icon}
        {title}
      </Link>
    </DropdownMenuItem>
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={product.name + " by Stackivo. Switch product"}
        className={cn(
          brand,
          "w-full transition-colors hover:bg-sidebar-hover max-md:w-[calc(100%-2.5rem)] data-[state=open]:bg-sidebar-hover",
          collapsed && "justify-center px-0",
        )}
      >
        <ProductGlyph product={product} className="size-7" />
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className={brandName}>{product.name}</span>
              <span className="block text-xs text-sidebar-muted">by Stackivo</span>
            </span>
            <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-sidebar-muted" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {row("/dashboard", "Stackivo home", <StackivoMark className="size-5" />)}
        {others.length > 0 && <DropdownMenuSeparator />}
        {others.map((item) => row(item.href, item.title, <ProductGlyph product={item.product!} />))}
        <DropdownMenuSeparator />
        {row("/dashboard/products", "Add or remove products", <LayoutGrid className="size-5" />)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const card = "mb-3 space-y-1 rounded-lg bg-sidebar-hover px-4 py-3 text-sm text-sidebar-foreground";
const cardAction =
  "flex min-h-11 items-center gap-2 font-semibold text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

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
  const { active, mine, pages, next, home, library } = useProductMenu(persona);
  const { visiting, pending, keep } = useVisiting();
  const shared = { collapsed, onNavigate };
  const product = accountant ? undefined : active;
  // Accountants (Track 1.8) see only the money side.
  const groups: PageGroup[] = accountant
    ? [{ label: "Accounts", items: primaryNav.filter((i) => ACCOUNTANT_NAV_HREFS.has(i.href)) }]
    : product
      ? pages
      : [{ items: [{ ...home, title: "Home" }] }, { label: "Your products", items: mine }];
  const among = groups.flatMap((g) => g.items);
  return (
    <>
      {product ? (
        <ProductSwitcher
          product={product}
          others={mine.filter((item) => item.product !== product)}
          {...shared}
        />
      ) : (
        <SidebarBrand {...shared} />
      )}
      <nav
        aria-label={product ? product.name : "Main"}
        className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-1 pb-4 [scrollbar-width:thin]"
      >
        {groups
          .filter((group) => group.items.length > 0)
          .map(({ label, items }) => (
            <section key={label ?? ""} aria-label={label}>
              {!collapsed && label && (
                <h2 className="px-3 pb-1 text-xs font-medium text-sidebar-muted">{label}</h2>
              )}
              <SidebarNav items={items} among={among} {...shared} />
            </section>
          ))}
      </nav>
      {product && !collapsed && visiting && (
        <div className={card}>
          <p className="pt-1">{visiting.name} isn’t in your products yet.</p>
          <button type="button" disabled={pending} onClick={keep} className={cardAction}>
            <Plus aria-hidden className="size-4" />
            Add {visiting.name}
          </button>
        </div>
      )}
      {product && !collapsed && !visiting && next && (
        <div className={card}>
          <p className="pt-1">{next.why}</p>
          <Link href={next.product.href} onClick={onNavigate} className={cardAction}>
            Try {next.product.name}
            <ArrowUpRight aria-hidden className="size-4" />
          </Link>
        </div>
      )}
      <nav aria-label="Account" className="border-t border-sidebar-border pt-2">
        <SidebarNav
          items={
            accountant ? secondaryNav : [product ? { ...home, title: "Home" } : library, ...secondaryNav]
          }
          {...shared}
        />
      </nav>
    </>
  );
}
