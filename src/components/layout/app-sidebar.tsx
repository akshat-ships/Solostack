"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type { NavPersona } from "@/constants/navigation";
import { SidebarBrand, SidebarMenu } from "./sidebar-menu";

const NARROW_QUERY = "(max-width: 1179px)";

export function AppSidebar({
  accountant = false,
  persona = null,
}: {
  accountant?: boolean;
  persona?: NavPersona;
}) {
  // Below ~1180px a 232px sidebar leaves too little room (headers truncate,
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
      data-surface="sidebar"
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col bg-sidebar px-3 pb-3 pt-4 text-sidebar-foreground transition-[width] duration-200 md:flex",
        collapsed ? "w-[68px]" : "w-[232px]",
      )}
    >
      <SidebarBrand collapsed={collapsed} />
      <SidebarMenu accountant={accountant} persona={persona} collapsed={collapsed} />
    </aside>
  );
}
