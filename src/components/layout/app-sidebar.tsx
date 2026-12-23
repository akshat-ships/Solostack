"use client";

import * as React from "react";
import Link from "next/link";
import { useProductMenu } from "@/features/products/workspace-menu";
import { ProductMark } from "@/features/products/mark";
import { StackivoMark } from "@/components/brand/stackivo-logo";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { primaryNav, secondaryNav, type NavPersona } from "@/constants/navigation";
import { SidebarNav } from "./sidebar-nav";
import { ACCOUNTANT_NAV_HREFS } from "@/features/organizations/accountant-access";

const NARROW_QUERY = "(max-width: 1179px)";

export function AppSidebar({
  accountant = false,
  persona = null,
}: {
  accountant?: boolean;
  persona?: NavPersona;
}) {
  const menu = useProductMenu(persona);
  const active = accountant ? undefined : menu.active;
  // Accountants (Track 1.8) see only the money side.
  const groups = accountant
    ? [{ label: "Accounts", items: primaryNav.filter((i) => ACCOUNTANT_NAV_HREFS.has(i.href)) }]
    : menu.groups;
  // Below ~1180px a 248px sidebar leaves too little room (headers truncate,
  // tables and KPI tiles overflow), so narrow windows start on the icon rail.
  // Expanding there is temporary and is not saved as the wide-screen choice.
  const [collapsed, setCollapsed] = React.useState(false);
  const userCollapsedRef = React.useRef(collapsed);
  const aiForcedRef = React.useRef(false);

  React.useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const onChange = () => {
      if (aiForcedRef.current) return;
      let next = mq.matches;
      try {
        next ||= localStorage.getItem("stackivo:sidebar-behaviour") === "collapsed";
      } catch {
        /* Use screen width when storage is disabled. */
      }
      userCollapsedRef.current = next;
      setCollapsed(next);
    };
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Keep the top-nav toggle icon in sync however the state changed.
  React.useEffect(() => {
    window.dispatchEvent(new CustomEvent("stackivo:sidebar-state", { detail: { collapsed } }));
  }, [collapsed]);

  React.useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key !== "stackivo:sidebar-behaviour") return;
      if (e.newValue === "collapsed") setCollapsed(true);
      else if (e.newValue === "expanded") setCollapsed(false);
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  React.useEffect(() => {
    const onToggle = () => {
      setCollapsed((value) => {
        const next = !value;
        if (!window.matchMedia(NARROW_QUERY).matches) {
          try {
            localStorage.setItem("stackivo:sidebar-behaviour", next ? "collapsed" : "expanded");
          } catch {
            /* The toggle still works for this session. */
          }
        }
        return next;
      });
    };
    window.addEventListener("stackivo:toggle-sidebar", onToggle);
    return () => window.removeEventListener("stackivo:toggle-sidebar", onToggle);
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const root = document.documentElement;
    const sync = () => {
      const aiOpen = root.classList.contains("stackivo-ai-open");
      if (aiOpen && !aiForcedRef.current) {
        userCollapsedRef.current = collapsed;
        aiForcedRef.current = true;
        setCollapsed(true);
      } else if (!aiOpen && aiForcedRef.current) {
        aiForcedRef.current = false;
        setCollapsed(userCollapsedRef.current);
      }
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [collapsed]);

  return (
    <aside
      className={cn(
        "dark hidden md:flex h-screen sticky top-0 shrink-0 flex-col border-r border-sidebar-border bg-card text-sidebar-foreground transition-[width] duration-200",
        collapsed ? "w-[68px]" : "w-[248px]",
      )}
    >
      <div
        className={cn(
          "flex h-[76px] items-center border-b border-sidebar-border/50 px-4",
          collapsed && "justify-center px-0",
        )}
      >
        <Link
          href={active ? "/dashboard/products" : "/dashboard"}
          className={cn(
            "flex items-center gap-2.5 rounded-lg font-semibold transition-colors",
            !collapsed && "px-1 py-1 hover:bg-sidebar-accent/70",
          )}
          aria-label={active ? "Switch products" : "Stackivo home"}
        >
          {active ? <ProductMark product={active} small /> : <StackivoMark className="size-9" />}
          {!collapsed && (
            <span>
              <span className="block font-display text-lg font-semibold tracking-tight">
                {active?.name ?? "Stackivo"}
              </span>
              <span className="block text-xs font-normal text-sidebar-foreground/70">
                {active ? "by Stackivo" : "Workspace"}
              </span>
            </span>
          )}
        </Link>
      </div>

      {/* Fades the last few px so a cut-off item reads as "scroll for more",
          not as broken layout; the extra bottom padding lets the final item
          scroll clear of the fade. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-8 pt-3 [mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)]">
        <div className="space-y-6">
          {groups.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <p className="mb-1.5 px-3 text-xs font-semibold uppercase tracking-widest text-sidebar-foreground/65">
                  {group.label}
                </p>
              )}
              {group.label === "Works with" && !collapsed && (
                <p className="px-3 pb-1 text-sm text-sidebar-foreground/75">{active?.why}</p>
              )}
              <SidebarNav items={group.items} collapsed={collapsed} isFreePlan={false} />
            </div>
          ))}
        </div>
      </div>

      <div className="px-2 pb-3">
        <Separator className="mb-2 bg-sidebar-border/60" />
        {!collapsed && (
          <p className="mb-1.5 px-3 text-xs font-semibold uppercase tracking-widest text-sidebar-foreground/65">
            Account
          </p>
        )}
        <SidebarNav items={secondaryNav} collapsed={collapsed} />
      </div>
    </aside>
  );
}
