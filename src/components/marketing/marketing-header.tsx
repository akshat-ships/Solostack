"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { StackivoLogo, StackivoMark, StackivoWordmark } from "@/components/brand/stackivo-logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { marketingTarget, productEntry } from "@/features/products/destination";
import { buildLoginRedirect } from "@/features/auth/routes";
import { cn } from "@/lib/utils";
import type { MarketingAuthState } from "@/features/marketing/types";

/** Logo left, centred links, one action on the right. */
const NAV_LINKS = [
  { href: "/products/collectant", label: "Collectant" },
  { href: "/products", label: "Products" },
  { href: "/tools", label: "Free tools" },
  { href: "/about", label: "About" },
];
const MENU_LINKS = [
  ...NAV_LINKS,
  { href: "/demo", label: "Try Collectant" },
  { href: "/docs", label: "Guides" },
  { href: "/contact", label: "Contact" },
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
        "sticky top-0 z-40 w-full border-b bg-card/95 backdrop-blur-xl transition-colors duration-200",
        scrolled ? "border-border" : "border-transparent",
      )}
    >
      <div className="relative mx-auto flex h-20 w-full max-w-[1240px] items-center px-5">
        <Link href="/" aria-label="Stackivo home" className="flex shrink-0 items-center gap-2.5">
          <StackivoMark className="size-9" />
          <StackivoWordmark className="text-xl" />
        </Link>

        <nav
          className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-2 lg:flex"
          aria-label="Main"
        >
          {NAV_LINKS.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              aria-current={pathname === l.href ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center px-2.5 font-medium transition-colors hover:text-primary",
                pathname === l.href && "text-primary",
              )}
            >
              {l.label}
            </Link>
          ))}
          {!authState.isAuthenticated && (
            <Link
              href={target ? buildLoginRedirect(target) : "/login"}
              data-cta="header_login"
              className="inline-flex min-h-11 items-center px-2.5 font-medium transition-colors hover:text-primary"
            >
              Log in
            </Link>
          )}
        </nav>

        {/* Right: CTAs */}
        <div className="ml-auto flex items-center gap-2">
          <HeaderCtas signedIn={authState.isAuthenticated} target={target} />

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="size-11 lg:hidden"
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
                {MENU_LINKS.map((l) => (
                  <Link
                    key={l.label}
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="rounded-lg px-3 py-3 font-medium hover:bg-accent"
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
  const entry = target ? productEntry(target, signedIn) : signedIn ? "/dashboard" : "/signup";
  return (
    <div className={mobile ? "grid gap-2" : "flex items-center"}>
      <Button asChild size={mobile ? "lg" : "default"}>
        <Link
          href={entry}
          onClick={onNavigate}
          data-cta={signedIn ? "header_dashboard" : mobile ? "mobile_menu_primary" : "header_primary"}
        >
          {signedIn ? "Open Stackivo" : "Get started"}
        </Link>
      </Button>
      {mobile && !signedIn && (
        <>
          <Button asChild variant="outline" size="lg">
            <Link
              href={target ? buildLoginRedirect(target) : "/login"}
              onClick={onNavigate}
              data-cta="mobile_menu_login"
            >
              Log in
            </Link>
          </Button>
          <Link
            href="/portal-access"
            onClick={onNavigate}
            className="inline-flex min-h-11 items-center justify-center text-sm text-muted-foreground hover:text-foreground"
          >
            Client? Open your page
          </Link>
        </>
      )}
    </div>
  );
}
