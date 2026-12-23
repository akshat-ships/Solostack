"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { StackivoLogo } from "@/components/brand/stackivo-logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { marketingTarget, productEntry } from "@/features/products/destination";
import { buildLoginRedirect } from "@/features/auth/routes";
import { cn } from "@/lib/utils";
import type { MarketingAuthState } from "@/features/marketing/types";

/**
 * Full-width sticky header: logo left, nav truly centered, CTAs right.
 * Flat links with an animated
 * brand-blue underline on hover.
 */
const NAV_LINKS = [
  { href: "/products/collectant", label: "Collectant" },
  { href: "/products", label: "Products" },
  { href: "/#workflow", label: "How it works" },
  { href: "/demo", label: "Demo" },
  { href: "/tools", label: "Free tools" },
  { href: "/docs", label: "Docs" },
];

export function MarketingHeader({ authState }: { authState: MarketingAuthState }) {
  const pathname = usePathname();
  const target = marketingTarget(pathname);
  const [scrolled, setScrolled] = React.useState(false);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 w-full border-b bg-card/95 backdrop-blur-xl transition-shadow duration-200",
        scrolled ? "border-border shadow-sm" : "border-border/70",
      )}
    >
      <div className="relative mx-auto flex h-[72px] w-full max-w-7xl items-center px-5 sm:px-8">
        <Link href="/" aria-label="Stackivo home" className="flex shrink-0 items-center gap-2">
          <StackivoLogo />
        </Link>

        {/* Nav — truly centered, independent of logo/CTA widths */}
        <nav
          className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 xl:flex"
          aria-label="Main"
        >
          {NAV_LINKS.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              className={cn(
                "relative inline-flex min-h-11 items-center px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                "after:absolute after:inset-x-3 after:bottom-0.5 after:h-px after:origin-center after:scale-x-0 after:bg-primary after:transition-transform after:duration-300 after:ease-out hover:after:scale-x-100",
                pathname === l.href && "text-foreground after:scale-x-100",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        {/* Right: CTAs */}
        <div className="ml-auto flex items-center gap-2">
          <HeaderCtas signedIn={authState.isAuthenticated} target={target} />

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-11 rounded-lg xl:hidden"
                aria-label="Open navigation"
              >
                {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-80 max-w-full overflow-y-auto bg-background p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <SheetDescription className="sr-only">
                Navigate Stackivo marketing pages or access your account.
              </SheetDescription>
              <div className="flex h-16 items-center border-b px-5">
                <Link
                  href="/"
                  onClick={() => setOpen(false)}
                  aria-label="Stackivo home"
                  className="flex items-center gap-2"
                >
                  <StackivoLogo />
                </Link>
              </div>
              <div className="flex flex-col gap-0.5 overflow-y-auto p-3">
                {NAV_LINKS.map((l) => (
                  <Link
                    key={l.label}
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="rounded-lg px-3 py-3 text-sm font-medium hover:bg-accent"
                  >
                    {l.label}
                  </Link>
                ))}
                <div className="my-2 border-t" />
                <HeaderCtas
                  signedIn={authState.isAuthenticated}
                  target={target}
                  onNavigate={() => setOpen(false)}
                />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

function HeaderCtas({
  signedIn,
  target,
  onNavigate,
}: {
  signedIn: boolean;
  target?: string;
  onNavigate?: () => void;
}) {
  const mobile = !!onNavigate;
  const label = signedIn
    ? target
      ? "Open workspace"
      : "Open dashboard"
    : target === "/dashboard/collectant"
      ? "Start with Collectant"
      : target === "/dashboard/products"
        ? "Choose products"
        : "Get started";
  const entry = target ? productEntry(target, signedIn) : signedIn ? "/dashboard" : "/signup";
  return (
    <div className={mobile ? "grid gap-2" : "hidden items-center gap-1.5 lg:flex"}>
      {!signedIn && (
        <Button
          asChild
          variant={mobile ? "outline" : "ghost"}
          size="sm"
          className={cn(
            "min-h-11 rounded-lg px-4 text-sm font-medium",
            !mobile && "text-muted-foreground hover:text-foreground",
          )}
        >
          <Link
            href={target ? buildLoginRedirect(target) : "/login"}
            onClick={onNavigate}
            data-cta={mobile ? "mobile_menu_login" : "header_login"}
          >
            Log in
          </Link>
        </Button>
      )}
      <Button
        asChild
        size="sm"
        className={cn("h-11 rounded-lg px-4 text-sm font-semibold shadow-sm", mobile && "order-first")}
      >
        <Link
          href={entry}
          onClick={onNavigate}
          data-cta={signedIn ? "header_dashboard" : mobile ? "mobile_menu_primary" : "header_primary"}
        >
          {label} <ArrowRight className="ml-1 size-3.5" />
        </Link>
      </Button>
      {mobile && !signedIn && (
        <Link
          href="/portal-access"
          onClick={onNavigate}
          className="inline-flex min-h-11 items-center justify-center text-xs text-muted-foreground hover:text-foreground"
        >
          Client? Access your portal &rarr;
        </Link>
      )}
    </div>
  );
}
