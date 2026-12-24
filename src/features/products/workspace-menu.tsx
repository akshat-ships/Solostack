"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  ClipboardList,
  FilePlus2,
  FileText,
  FolderOpen,
  Upload,
  Files,
  LayoutGrid,
  Plus,
  SlidersHorizontal,
  FileCheck2,
  CalendarDays,
  HandCoins,
  type LucideIcon,
} from "lucide-react";
import {
  primaryNav,
  navGroupsFor,
  type NavGroup,
  type NavItem,
  type NavPersona,
} from "@/constants/navigation";
import { useOrgContext } from "@/features/organizations/context";
import { useProfile } from "@/features/profile/context";
import { sections } from "../deals/sections";
import { categories, lookup, products, type Product, type Slug } from "./catalog";
import { useBundle } from "./preferences";

const icons: Partial<Record<Slug, LucideIcon>> = {
  collectant: HandCoins,
  reviewer: FileCheck2,
  negotiator: SlidersHorizontal,
  questionnaires: ClipboardList,
};
const library: NavItem = { title: "Add products", href: "/dashboard/products", icon: LayoutGrid };
const home = primaryNav.find((item) => item.href === "/dashboard")!;

export function useBundleScope() {
  const { currentOrgId } = useOrgContext();
  const { profile } = useProfile();
  return currentOrgId && profile?.userId ? profile.userId + ":" + currentOrgId : null;
}
function item(p: Product): NavItem {
  const original = primaryNav.find((n) => n.href === p.href);
  return original ?? { title: p.name, href: p.href, icon: icons[p.slug] ?? FolderOpen };
}
function localItems(p: Product, chosen: Set<Slug>): NavItem[] {
  if (p.slug === "collectant")
    return [
      ...sections
        .filter((s) => s.menu)
        .map(({ title, id, icon }) => ({ icon, title, href: p.href + "#" + id })),
      ...(chosen.has("invoices")
        ? [{ title: "Invoices you sent", href: p.href + "/invoices", icon: FileText }]
        : []),
      { title: "Import balances", href: p.href + "#import", icon: Upload },
      { title: "Offers & terms", href: p.href + "#terms", icon: Files },
    ];
  const links: NavItem[] = [];
  if (p.slug === "negotiator" || p.slug === "reviewer") {
    links.push(
      { title: "New offer", icon: Plus, href: p.href + "#add" },
      { title: "All deals", icon: FolderOpen, href: p.href + "#cases" },
    );
  }
  if (
    [
      "invoices",
      "proposals",
      "contracts",
      "templates",
      "meetings",
      "questionnaires",
      "welcome",
    ].includes(p.slug)
  )
    links.push({ title: "Create new", icon: FilePlus2, href: p.href + "/new" });
  if (p.slug === "clients" || p.slug === "projects")
    links.push({
      title: p.slug === "clients" ? "Add client" : "New project",
      icon: Plus,
      href: p.href + "?create=1",
    });
  if (p.slug === "meetings")
    links.push({ title: "Availability", icon: CalendarDays, href: p.href + "/availability" });
  if (p.slug === "invoices")
    links.push(
      { title: "Recurring", icon: CalendarDays, href: p.href + "/recurring" },
      { title: "TDS", icon: ClipboardList, href: p.href + "/tds" },
    );
  if (p.slug === "compliance")
    links.push({ title: "Barter log", icon: ClipboardList, href: p.href + "/barter" });
  if (p.slug === "documents")
    links.push(
      ...["proposals", "contracts", "questionnaires", "welcome", "lead-forms"].map((slug) =>
        item(lookup(slug)!),
      ),
    );
  return links;
}
function row(p: Product, open: boolean, chosen: Set<Slug>): NavItem {
  return { ...item(p), title: p.name, product: p, children: open ? localItems(p, chosen) : undefined };
}
// The full menu for a kind of work. Only people invited to a workspace start with it.
function starters(persona: NavPersona): Slug[] {
  const hrefs = new Set(navGroupsFor(persona).flatMap((g) => g.items.map((n) => n.href)));
  // The three agents were one "Deals" entry before they became products.
  if (hrefs.has("/dashboard/deals"))
    for (const slug of ["collectant", "negotiator", "reviewer"]) hrefs.add("/dashboard/" + slug);
  return products.filter((p) => hrefs.has(p.href)).map((p) => p.slug);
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
  const slug = (usePathname() ?? "").split("/")[2] ?? "";
  return lookup(slug === "deals" ? "collectant" : slug);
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
/** Only the chosen products, grouped the way the catalogue is. Looking at another one never adds it. */
export function useProductMenu(persona: NavPersona) {
  const active = useOpenProduct();
  const chosen = new Set<Slug>(useChosen(persona));
  const groups: NavGroup[] = categories
    .map((label) => ({
      label,
      items: products
        .filter((p) => p.category === label && chosen.has(p.slug))
        .map((p) => row(p, p === active, chosen)),
    }))
    .filter((g) => g.items.length > 0);
  return { active, groups, home, library };
}
