import {
  Activity,
  BookOpen,
  BookTemplate,
  Building2,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  Clock,
  Eye,
  FilePlus2,
  Files,
  FileSignature,
  FileText,
  FolderKanban,
  FolderOpen,
  HandCoins,
  Landmark,
  LayoutDashboard,
  MailPlus,
  Palette,
  Plus,
  Receipt,
  Repeat,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { sections } from "../deals/sections";
import type { Slug } from "./catalog";

export interface ProductPage {
  title: string;
  href: string;
  icon: LucideIcon;
}
export interface PageGroup {
  label?: string;
  items: ProductPage[];
}
const page = (title: string, path: string, icon: LucideIcon): ProductPage => ({
  title,
  href: "/dashboard/" + path,
  icon,
});
const offers = (slug: "negotiator" | "reviewer", title: string, tool: ProductPage): PageGroup[] => [
  {
    items: [
      page(title, slug, Files),
      page("New offer", slug + "#add", Plus),
      page("All deals", slug + "#cases", FolderOpen),
      tool,
    ],
  },
];

/**
 * The pages inside a product, in the order its sidebar shows them. List only
 * pages that exist. The first one is the product's own front page.
 */
export function pagesOf(
  slug: Slug,
  { chosen = [], orgId }: { chosen?: readonly Slug[]; orgId?: string | null } = {},
): PageGroup[] {
  switch (slug) {
    case "collectant":
      return [
        {
          items: sections
            .filter((s) => !s.id || s.menu || s.id === "outcomes" || s.id === "limits")
            .map((s) => page(s.title, "collectant" + (s.id && "#" + s.id), s.icon)),
        },
        ...(chosen.includes("invoices")
          ? [
              {
                label: "From Invoices",
                items: [
                  page("Invoices you sent", "collectant/invoices", FileText),
                  page("Bank matches", "collectant/bank", Landmark),
                ],
              },
            ]
          : []),
        {
          label: "Tools",
          items: [
            page("Import balances", "collectant#import", Upload),
            page("Offers & terms", "collectant#terms", Files),
          ],
        },
      ];
    case "negotiator":
      return offers(slug, "Offers", page("My rates", "negotiator#rates", SlidersHorizontal));
    case "reviewer":
      return offers(slug, "Terms", page("Terms I watch", "reviewer#watch", Eye));
    case "invoices":
      return [
        {
          items: [
            page("All invoices", "invoices", FileText),
            page("New invoice", "invoices/new", FilePlus2),
            page("Repeating", "invoices/recurring", Repeat),
          ],
        },
        {
          label: "Compliance",
          items: [
            page("This year", "compliance", ShieldCheck),
            page("Tax deducted", "invoices/tds", Receipt),
            page("Paid in products", "compliance/barter", HandCoins),
          ],
        },
      ];
    case "documents":
      return [
        { items: [page("Overview", "documents", LayoutDashboard)] },
        {
          label: "Before the work",
          items: [
            page("Lead Forms", "lead-forms", ClipboardList),
            page("Questionnaires", "questionnaires", ClipboardList),
            page("Proposals", "proposals", FilePlus2),
          ],
        },
        {
          label: "Once they say yes",
          items: [
            page("Contracts", "contracts", FileSignature),
            page("Welcome Docs", "welcome", BookOpen),
          ],
        },
        { label: "Reuse", items: [page("Templates", "templates", BookTemplate)] },
      ];
    case "clients":
      return [
        { items: [page("All clients", "clients", Users)] },
        {
          label: "The work",
          items: [page("Projects", "projects", FolderKanban), page("Time", "time", Clock)],
        },
        {
          label: "Stay in touch",
          items: [
            page("Meetings", "meetings", CalendarClock),
            page("Your hours", "meetings/availability", CalendarDays),
            page("Portal", "portal", Workflow),
          ],
        },
      ];
    case "pulse":
      return [{ items: [page("Overview", "pulse", Activity)] }];
    case "organizations":
      return [
        ...(orgId
          ? [
              {
                label: "This workspace",
                items: [
                  page("Overview", `organizations/${orgId}?tab=overview`, LayoutDashboard),
                  page("People", `organizations/${orgId}?tab=members`, Users),
                  page("Invitations", `organizations/${orgId}?tab=invitations`, MailPlus),
                  page("Branding", `organizations/${orgId}?tab=branding`, Palette),
                  page("Advanced", `organizations/${orgId}?tab=advanced`, SlidersHorizontal),
                ],
              },
            ]
          : []),
        {
          label: "All workspaces",
          items: [
            page("Your workspaces", "organizations?all=1", Building2),
            page("New workspace", "organizations/new", Plus),
          ],
        },
      ];
  }
}
