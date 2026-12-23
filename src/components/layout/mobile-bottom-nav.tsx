"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid } from "lucide-react";
import { CrewFace } from "@/features/crew/crew";
import { lookup } from "@/features/products/catalog";
import { ProductGlyph } from "@/features/products/mark";
import { openIvo } from "@/features/ai-workflows/components/ivo-entry-point";

const tab =
  "flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const money = ["invoices", "collections", "compliance"];

/** Phones only. Everything else is in the menu at the top of the screen. */
export function MobileBottomNav() {
  const path = usePathname() ?? "";
  const slug = path.split("/")[2] ?? "";
  const here = (on: boolean) => (on ? ("page" as const) : undefined);
  return (
    <nav
      aria-label="Shortcuts"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card px-1 md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <Link href="/dashboard" className={tab} aria-current={here(path === "/dashboard")}>
        <Home className="size-5" />
        Home
      </Link>
      <Link href="/dashboard/invoices" className={tab} aria-current={here(money.includes(slug))}>
        <ProductGlyph product={lookup("invoices")!} className="text-current" />
        Money
      </Link>
      <button type="button" className={tab} onClick={() => openIvo()}>
        <CrewFace who="ivo" className="size-7 rounded-full" />
        Ivo
      </button>
      <Link
        href="/dashboard/collectant"
        className={tab}
        aria-current={here(slug === "collectant" || slug === "deals")}
      >
        <ProductGlyph product={lookup("collectant")!} className="text-current" />
        Cases
      </Link>
      <Link href="/dashboard/products" className={tab} aria-current={here(slug === "products")}>
        <LayoutGrid className="size-5" />
        Products
      </Link>
    </nav>
  );
}
