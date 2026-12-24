import {
  LayoutDashboard,
  Users,
  ClipboardList,
  FolderKanban,
  FilePlus2,
  Files,
  BookTemplate,
  FileText,
  FileSignature,
  BookOpen,
  CalendarClock,
  Workflow,
  Clock,
  Activity,
  Settings,
  LifeBuoy,
  Building2,
  ShieldCheck,
  type LucideIcon,
  HandCoins,
  BriefcaseBusiness,
  LayoutGrid, SlidersHorizontal, FileCheck2,
} from "lucide-react";

import type { Product } from "@/features/products/catalog";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
  /**
   * When true, this nav item is locked behind a paid plan. The sidebar
   * renders a Pro badge next to the title for free-plan users.
   * Navigating still works — the page itself enforces the gate.
   */
  proRequired?: true;
  /** Set for product rows, which use the product's own mark instead of `icon`. */
  product?: Product;
  /** Pages inside the open product, shown beneath it. */
  children?: NavItem[];
}

export const primaryNav: NavItem[] = [
  { title: "Dashboard",    href: "/dashboard",          icon: LayoutDashboard },
  { title: "Deals",        href: "/dashboard/deals",    icon: BriefcaseBusiness },
  { title: "Clients",      href: "/dashboard/clients",  icon: Users },
  { title: "Lead Forms",   href: "/dashboard/lead-forms", icon: ClipboardList },
  { title: "Projects",     href: "/dashboard/projects", icon: FolderKanban },
  { title: "Organizations",href: "/dashboard/organizations", icon: Building2 },
  { title: "Documents",    href: "/dashboard/documents", icon: Files },
  { title: "Proposals",    href: "/dashboard/proposals",icon: FilePlus2 },
  { title: "Templates",    href: "/dashboard/templates", icon: BookTemplate },
  { title: "Invoices",     href: "/dashboard/invoices", icon: FileText },
  { title: "Invoices you sent", href: "/dashboard/collectant/invoices", icon: HandCoins },
  { title: "Compliance",   href: "/dashboard/compliance", icon: ShieldCheck },
  { title: "Contracts",    href: "/dashboard/contracts",icon: FileSignature },
  { title: "Welcome Docs", href: "/dashboard/welcome",  icon: BookOpen },
  { title: "Meetings",     href: "/dashboard/meetings", icon: CalendarClock },
  { title: "Portal",       href: "/dashboard/portal",   icon: Workflow,      proRequired: true },
  { title: "Time",         href: "/dashboard/time",     icon: Clock,         proRequired: true },
  { title: "Pulse",        href: "/dashboard/pulse",    icon: Activity,      proRequired: true },
];

export const secondaryNav: NavItem[] = [
  { title: "Settings",      href: "/dashboard/settings", icon: Settings },
  { title: "Help & support",href: "/help",               icon: LifeBuoy },
];

/** Flat list of every nav item — useful for breadcrumbs and command palette. */
export const allNavItems: NavItem[] = [
  ...primaryNav, ...secondaryNav,
  { title:"All products",href:"/dashboard/products",icon:LayoutGrid },
  { title:"Collectant",href:"/dashboard/collectant",icon:HandCoins },
  { title:"Negotiator",href:"/dashboard/negotiator",icon:SlidersHorizontal },
  { title:"Reviewer",href:"/dashboard/reviewer",icon:FileCheck2 },
];

// --- Persona-shaped sidebar (0116) -------------------------------------------

export type NavPersona = "freelancer" | "agency" | "creator" | "services" | null;
export interface NavGroup {
  label: string;
  items: NavItem[];
}

const byTitle = (titles: string[]): NavItem[] =>
  titles.flatMap((t) => primaryNav.filter((i) => i.title === t));

const teamItem: NavItem = { title: "Team", href: "/dashboard/organizations", icon: Building2 };
const barterItem: NavItem = { title: "Barter log", href: "/dashboard/compliance/barter", icon: HandCoins };

/**
 * Sidebar groups for the kind of work the user said they do. Hidden items
 * still work by URL and from the command palette — this only decides what
 * a new user has to look at. `null` (accounts from before the question)
 * keeps the original layout.
 */
export function navGroupsFor(persona: NavPersona): NavGroup[] {
  const money = byTitle(["Deals", "Invoices", "Invoices you sent", "Compliance"]);
  if (persona === "creator") {
    return [
      { label: "Workspace", items: byTitle(["Dashboard", "Clients", "Meetings"]) },
      { label: "Money", items: [...money, barterItem] },
      { label: "Documents", items: byTitle(["Documents", "Templates"]) },
      { label: "Growth", items: byTitle(["Portal", "Pulse"]) },
    ];
  }
  const workspace =
    persona === "agency"
      ? [...byTitle(["Dashboard", "Clients", "Projects"]), teamItem, ...byTitle(["Meetings"])]
      : persona
        ? byTitle(["Dashboard", "Clients", "Projects", "Meetings"])
        : byTitle(["Dashboard", "Clients", "Projects", "Organizations", "Meetings"]);
  return [
    { label: "Workspace", items: workspace },
    // Invoices etc. used to sit under "Documents"; creators already had a
    // Money group, so every persona gets the same shape now.
    { label: "Money", items: money },
    { label: "Documents", items: byTitle(["Documents", "Templates"]) },
    { label: "Growth", items: byTitle(["Portal", "Time", "Pulse"]) },
  ];
}
