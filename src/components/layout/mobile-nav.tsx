"use client";

import * as React from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import type { NavPersona } from "@/constants/navigation";
import { SidebarBrand, SidebarMenu } from "./sidebar-menu";
import { useMobileNav } from "./mobile-nav-context";

/** Top-nav menu button. Drives the shared mobile nav drawer state. */
export function MobileNavTrigger() {
  const { toggle } = useMobileNav();
  return (
    <Button variant="ghost" size="icon" className="size-11 md:hidden" onClick={toggle} aria-label="Open menu">
      <Menu className="!size-5" />
    </Button>
  );
}

/** The same navy menu as the desktop sidebar, in a drawer. */
export function MobileNav({
  accountant = false,
  persona = null,
}: {
  accountant?: boolean;
  persona?: NavPersona;
}) {
  const { open, setOpen } = useMobileNav();
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        side="left"
        data-surface="sidebar"
        className="flex w-[86vw] max-w-[320px] flex-col border-0 bg-sidebar px-3 text-sidebar-foreground"
        style={{
          paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)",
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)",
        }}
      >
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <SheetDescription className="sr-only">Primary application navigation</SheetDescription>
        <SidebarBrand onNavigate={close} />
        <SidebarMenu accountant={accountant} persona={persona} onNavigate={close} />
      </SheetContent>
    </Sheet>
  );
}
