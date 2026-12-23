"use client";

import * as React from "react";
import Link from "next/link";
import { useDealHash, navigateDeal } from "@/features/deals/use-deal-navigation";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { ProductGlyph } from "@/features/products/mark";
import type { NavItem } from "@/constants/navigation";

interface SidebarNavProps {
  items: NavItem[];
  collapsed?: boolean;
  onNavigate?: () => void;
}

const DEAL_PAGES = ["/dashboard/collectant", "/dashboard/negotiator", "/dashboard/reviewer"];

/** Menu rows on the navy sidebar. The open product lists its own pages below it. */
export function SidebarNav({ items, collapsed, onNavigate }: SidebarNavProps) {
  const path = usePathname();
  const pathname = path === "/dashboard/deals" ? "/dashboard/collectant" : path;
  const hash = useDealHash();
  const target = pathname + hash;
  const all = items.flatMap((i) => [i, ...(i.children ?? [])]);
  const matches = (href: string) =>
    pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
  // Only the most specific match lights up: on /dashboard/compliance/barter,
  // "Barter log" — not "Compliance" as well.
  const activeHref =
    all.find((i) => i.href === target)?.href ??
    all
      .map((i) => i.href)
      .filter(matches)
      .sort((a, b) => b.length - a.length)[0];

  function link(item: NavItem, nested = false) {
    const current = item.href === activeHref;
    // The product row stays filled while one of its own pages is open.
    const filled = current || !!item.children?.some((c) => c.href === activeHref);
    const Icon = item.icon;
    return (
      <Link
        href={item.href}
        data-tour={item.href}
        onClick={(event) => {
          const [base, fragment] = item.href.split("#");
          if (
            base === pathname &&
            DEAL_PAGES.includes(base) &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey &&
            !event.shiftKey &&
            event.button === 0
          ) {
            event.preventDefault();
            navigateDeal(fragment === "add" ? "new" : (fragment ?? ""));
          }
          onNavigate?.();
        }}
        aria-label={item.title}
        aria-current={current ? "page" : undefined}
        title={collapsed ? item.title : undefined}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors md:min-h-10",
          "text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-accent-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          nested && "md:min-h-9",
          filled && !nested && "bg-sidebar-accent text-sidebar-accent-foreground",
          current && nested && "font-semibold text-sidebar-accent-foreground",
          collapsed && "justify-center px-0",
        )}
      >
        {!nested &&
          (item.product ? (
            <ProductGlyph product={item.product} />
          ) : (
            <Icon
              className={cn(
                "size-5 shrink-0",
                item.href === "/dashboard" ? "text-category-work" : "text-sidebar-muted",
              )}
            />
          ))}
        {!collapsed && <span className="truncate">{item.title}</span>}
        {!collapsed && item.badge ? (
          <span
            className={cn(
              "ml-auto rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
              filled
                ? "bg-sidebar-accent-foreground text-sidebar"
                : "bg-sidebar-accent text-sidebar-accent-foreground",
            )}
          >
            {item.badge}
          </span>
        ) : null}
      </Link>
    );
  }

  return (
    <ul className="space-y-0.5">
      {items.map((item) => (
        <li key={item.href}>
          {link(item)}
          {!collapsed && !!item.children?.length && (
            <ul className="my-1 ml-5 border-l border-sidebar-border pl-2">
              {item.children.map((child) => (
                <li key={child.href}>{link(child, true)}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
