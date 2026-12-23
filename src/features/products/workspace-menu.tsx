"use client";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  ClipboardList,
  FilePlus2,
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
import { lookup, type Product, type Slug } from "./catalog";
import { useBundle } from "./preferences";

const icons: Partial<Record<Slug, LucideIcon>> = {
  collectant: HandCoins,
  reviewer: FileCheck2,
  negotiator: SlidersHorizontal,
  questionnaires: ClipboardList,
};
const library: NavItem = { title: "All products", href: "/dashboard/products", icon: LayoutGrid };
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
function localItems(p: Product): NavItem[] {
  if (p.slug === "collectant")
    return [
      ...sections.map(({ title, id, icon }) => ({
        icon,
        title,
        href: p.href + (id ? "#" + id : ""),
      })),
      { title: "Import balances", href: p.href + "#import", icon: Upload },
      { title: "Offers & terms", href: p.href + "#terms", icon: Files },
    ];
  const links: NavItem[] = [item(p)];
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
  if (p.slug === "collections")
    links.push({ title: "Import", icon: FilePlus2, href: p.href + "/import" });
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
export function useProductMenu(persona: NavPersona) {
  const path = usePathname();
  const slug = path.split("/")[2];
  const active = lookup(slug === "deals" ? "collectant" : slug);
  const scope = useBundleScope();
  const { ids } = useBundle(scope ?? "none");
  const groups: NavGroup[] = [];
  const local = active ? localItems(active) : [];
  const pinned =
    ids?.map((s) => item(lookup(s)!)).filter((n) => !local.some((l) => l.href === n.href)) ?? [];
  if (active) groups.push({ label: active.name, items: local });
  if (!active && !ids) {
    const defaults = navGroupsFor(persona);
    return {
      active,
      groups: defaults.map((g, i) => ({
        ...g,
        items: [
          ...g.items.map((n) => (n.href === "/dashboard/deals" ? item(lookup("collectant")!) : n)),
          ...(i === 0 ? [library] : []),
        ],
      })),
    };
  }
  if (pinned.length) groups.push({ label: "My bundle", items: pinned });
  groups.push({ label: "Stackivo", items: [home, library] });
  if (active && ![...local, ...pinned].some((p) => p.href === "/dashboard/" + active.next)) {
    const next = lookup(active.next)!;
    groups.push({ label: "Works with", items: [{ ...item(next), icon: ArrowUpRight }] });
  }
  return { active, groups };
}
