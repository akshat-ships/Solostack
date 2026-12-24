"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid } from "lucide-react";
import { CrewFace } from "@/features/crew/crew";
import { lookup, type Slug } from "@/features/products/catalog";
import { ProductGlyph } from "@/features/products/mark";
import { useChosen } from "@/features/products/workspace-menu";
import { useProfile } from "@/features/profile/context";
import { openIvo } from "@/features/ai-workflows/components/ivo-entry-point";

const tab =
  "flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
// The ones people open most, so they get a place at the bottom first.
const daily: Slug[] = ["collectant", "invoices", "negotiator", "reviewer", "projects", "clients"];

/** Phones only. Everything else is in the menu at the top of the screen. */
export function MobileBottomNav() {
  const path = usePathname() ?? "";
  const { profile } = useProfile();
  const chosen = useChosen(profile?.persona ?? null);
  const slug = path.split("/")[2] ?? "";
  const here = (on: boolean) => (on ? ("page" as const) : undefined);
  const [first, second] = [
    ...daily.filter((s) => chosen.includes(s)),
    ...chosen.filter((s) => !daily.includes(s)),
  ];
  const product = (id?: Slug) =>
    id && (
      <Link
        href={lookup(id)!.href}
        className={tab}
        aria-current={here(slug === id || (id === "collectant" && slug === "deals"))}
      >
        <ProductGlyph product={lookup(id)!} className="text-current" />
        <span className="max-w-full truncate">{lookup(id)!.name}</span>
      </Link>
    );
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
      {product(first)}
      <button type="button" className={tab} onClick={() => openIvo()}>
        <CrewFace who="ivo" className="size-7 rounded-full" />
        Ivo
      </button>
      {product(second)}
      <Link href="/dashboard/products" className={tab} aria-current={here(slug === "products")}>
        <LayoutGrid className="size-5" />
        Products
      </Link>
    </nav>
  );
}
