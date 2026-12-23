"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { lookup } from "@/features/products/catalog";
import { ProductMark } from "@/features/products/mark";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { StackivoMark } from "@/components/brand/stackivo-logo";
import { UserNav } from "./user-nav";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { CommandPaletteTrigger } from "@/components/shared/command-palette";
import { NotificationsMenu } from "@/components/shared/notifications-menu";
import { Separator } from "@/components/ui/separator";
import { StackivoAiAssistant } from "@/features/ai-workflows/components/stackivo-ai-assistant";
import { Button } from "@/components/ui/button";
import { OrgSwitcher } from "@/features/organizations/components/org-switcher";

interface TopNavProps {
  standalone?: boolean;
  aiUser?: {
    name?: string | null;
    businessName?: string | null;
  };
}

export function TopNav({ aiUser, standalone }: TopNavProps) {
  const slug = usePathname().split("/")[2];
  const active = standalone ? lookup(slug === "deals" ? "collectant" : slug) : undefined;
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);

  React.useEffect(() => {
    setSidebarCollapsed(
      window.matchMedia("(max-width: 1179px)").matches ||
        localStorage.getItem("stackivo:sidebar-behaviour") === "collapsed",
    );
    const onState = (event: Event) => {
      setSidebarCollapsed(Boolean((event as CustomEvent<{ collapsed: boolean }>).detail?.collapsed));
    };
    window.addEventListener("stackivo:sidebar-state", onState);
    return () => window.removeEventListener("stackivo:sidebar-state", onState);
  }, []);

  return (
    <header
      className="sticky top-0 z-30 flex items-center gap-2 border-b border-border/70 bg-background/90 px-3 backdrop-blur-xl md:gap-3 md:px-7"
      style={{
        height: "calc(3.5rem + env(safe-area-inset-top, 0px))",
        paddingTop: "env(safe-area-inset-top, 0px)",
      }}
    >
      {/* Mobile brand — mark + wordmark. No hamburger needed; navigation
          lives entirely in the bottom bar and its sheets. */}
      <Link
        href={standalone ? "/dashboard/products" : "/dashboard"}
        className="flex min-h-11 min-w-0 items-center gap-2 md:hidden"
        aria-label={standalone ? "Switch products" : "Stackivo home"}
      >
        {active ? <ProductMark product={active} small /> : <StackivoMark className="h-7 w-7" />}
        <span className="truncate text-sm font-semibold tracking-tight">
          {active?.name ?? "Stackivo"}
        </span>
      </Link>

      {/* Desktop breadcrumbs */}
      <div className="hidden min-w-0 shrink items-center gap-3 md:flex">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 text-muted-foreground"
          onClick={() => window.dispatchEvent(new Event("stackivo:toggle-sidebar"))}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </Button>
        <Breadcrumbs className="min-w-0" />
      </div>

      {/* Desktop command palette */}
      <div className="hidden min-w-[8.5rem] flex-1 items-center justify-center px-2 md:flex">
        <CommandPaletteTrigger className="max-w-sm" />
      </div>

      {/* Flexible spacer on mobile so right cluster hugs the edge */}
      <div className="flex-1 md:hidden" />

      {/* Right cluster — theme toggle hidden on mobile (lives inside user menu) */}
      <div className="flex shrink-0 items-center gap-0.5 md:gap-1">
        <div className={standalone ? "hidden md:contents" : "contents"}>
          <StackivoAiAssistant user={aiUser} />
          <NotificationsMenu />
        </div>
        <span className="hidden md:inline-flex">
          <ThemeToggle />
        </span>
        <Separator orientation="vertical" className="mx-1 hidden h-5 md:block" />
        <OrgSwitcher />
        <Separator orientation="vertical" className="mx-1 hidden h-5 md:block" />
        <UserNav />
      </div>
    </header>
  );
}
