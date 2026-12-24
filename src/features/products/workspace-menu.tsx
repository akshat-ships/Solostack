"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import { primaryNav, navGroupsFor, type NavItem, type NavPersona } from "@/constants/navigation";
import { useOrgContext } from "@/features/organizations/context";
import { useProfile } from "@/features/profile/context";
import { productOf, products, suggestionsFor, lookup, type Slug } from "./catalog";
import { pagesOf } from "./pages";
import { useBundle } from "./preferences";

const library: NavItem = { title: "Add products", href: "/dashboard/products", icon: LayoutGrid };
const home = primaryNav.find((item) => item.href === "/dashboard")!;

export function useBundleScope() {
  const { currentOrgId } = useOrgContext();
  const { profile } = useProfile();
  return currentOrgId && profile?.userId ? profile.userId + ":" + currentOrgId : null;
}
// The full menu for a kind of work. Only people invited to a workspace start with it.
function starters(persona: NavPersona): Slug[] {
  const slugs = new Set(
    navGroupsFor(persona).flatMap((g) =>
      g.items.map((n) => productOf(n.href.split("/")[2] ?? "")?.slug),
    ),
  );
  // The three agents were one "Deals" entry before they became products.
  if (slugs.has("collectant")) slugs.add("negotiator").add("reviewer");
  return products.filter((p) => slugs.has(p.slug)).map((p) => p.slug);
}
/**
 * The products in someone's menu. An owner starts with none and adds their own.
 * An invited teammate starts with the usual ones for the work.
 */
export function useChosen(persona: NavPersona): Slug[] {
  const { ids, guest } = useBundle(useBundleScope() ?? "none");
  return ids ?? (guest ? starters(persona) : []);
}
function useOpenProduct() {
  const [, area, slug = ""] = (usePathname() ?? "").split("/");
  return area === "dashboard" ? productOf(slug) : undefined;
}
/** The first product a new owner opens becomes the first one in their menu. */
export function FirstProduct() {
  const { fresh, pending, warning, save } = useBundle(useBundleScope() ?? "none");
  const slug = useOpenProduct()?.slug;
  useEffect(() => {
    // Workspaces are how someone manages an account, not the work they came to do.
    if (fresh && !pending && !warning && slug && slug !== "organizations") save([slug]);
    // `save` changes on every render; the other values decide when to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh, pending, warning, slug]);
  return null;
}
/** The open product, when it isn't in the menu yet. */
export function useVisiting() {
  const bundle = useBundle(useBundleScope() ?? "none");
  const product = useOpenProduct();
  const visiting = product && bundle.ids && !bundle.ids.includes(product.slug) ? product : null;
  return {
    visiting,
    pending: bundle.pending,
    keep: () => visiting && bundle.save([...(bundle.ids ?? []), visiting.slug]),
  };
}
/**
 * Inside a product, the menu is that product's own pages and one idea for what
 * to add next. Everywhere else it is the list of chosen products.
 */
export function useProductMenu(persona: NavPersona) {
  const active = useOpenProduct();
  const chosen = useChosen(persona);
  const { currentOrgId } = useOrgContext();
  // Its invoice pages stay listed while one of them is open.
  const chasing = (usePathname() ?? "").startsWith("/dashboard/collectant/");
  const mine = products
    .filter((p) => chosen.includes(p.slug))
    .map((p): NavItem => ({ title: p.name, href: p.href, icon: LayoutGrid, product: p }));
  const idea =
    active && suggestionsFor([active.slug], products.length).find((s) => !chosen.includes(s.slug));
  return {
    active,
    mine,
    pages: active
      ? pagesOf(active.slug, { chosen: chasing ? [...chosen, "invoices"] : chosen, orgId: currentOrgId })
      : [],
    next: idea && { product: lookup(idea.slug)!, why: idea.why },
    home,
    library,
  };
}
