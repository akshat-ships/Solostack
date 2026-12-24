"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { allNavItems } from "@/constants/navigation";

interface Crumb {
  label: string;
  href: string;
}

function titleCase(segment: string) {
  return segment
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Matches standard UUID v1–v5 format. */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Tools that live at the top level but belong to a product. The product's crumb
 * is injected before them so users can navigate back.
 */
const DOCUMENTS_CRUMB: Crumb = { label: "Documents", href: "/dashboard/documents" };
const CLIENTS_CRUMB: Crumb = { label: "Clients", href: "/dashboard/clients" };
const PARENT_CRUMBS: Record<string, Crumb> = {
  "/dashboard/proposals": DOCUMENTS_CRUMB,
  "/dashboard/contracts": DOCUMENTS_CRUMB,
  "/dashboard/welcome": DOCUMENTS_CRUMB,
  "/dashboard/questionnaires": DOCUMENTS_CRUMB,
  "/dashboard/lead-forms": DOCUMENTS_CRUMB,
  "/dashboard/templates": DOCUMENTS_CRUMB,
  "/dashboard/projects": CLIENTS_CRUMB,
  "/dashboard/time": CLIENTS_CRUMB,
  "/dashboard/meetings": CLIENTS_CRUMB,
  "/dashboard/portal": CLIENTS_CRUMB,
  "/dashboard/compliance": { label: "Invoices", href: "/dashboard/invoices" },
};

/**
 * Derives breadcrumbs from the current pathname. Uses the nav constants to
 * resolve known labels (e.g., "pulse" → "Pulse") and title-cases the rest.
 * UUID segments are skipped — the parent route name gives sufficient context.
 */
function buildCrumbs(pathname: string): Crumb[] {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return [];

  const crumbs: Crumb[] = [];
  let acc = "";

  for (const seg of segments) {
    acc += `/${seg}`;

    // Skip route-group prefixes if they ever leak through
    if (seg.startsWith("(") && seg.endsWith(")")) continue;

    // Skip UUID segments — showing the parent route name is sufficient context
    if (UUID_RE.test(seg)) continue;

    // Inject a hub crumb (e.g., Documents) for sections that live at the top
    // level, so the trail can lead back to the hub.
    const parent = PARENT_CRUMBS[acc];
    if (parent && !crumbs.some((c) => c.href === parent.href)) {
      crumbs.push(parent);
    }

    const known = allNavItems.find((item) => item.href === acc);
    const label = known ? known.title : titleCase(decodeURIComponent(seg));

    crumbs.push({ label, href: acc });
  }

  return crumbs;
}

interface BreadcrumbsProps {
  className?: string;
  /** Optionally override the auto-derived crumbs (e.g., for dynamic detail pages) */
  items?: Crumb[];
}

export function Breadcrumbs({ className, items }: BreadcrumbsProps) {
  const pathname = usePathname();
  const all = items ?? buildCrumbs(pathname);
  // The sidebar already says "Dashboard"; deeper pages lead with their section.
  const crumbs = all.length > 1 && all[0].href === "/dashboard" ? all.slice(1) : all;

  if (crumbs.length === 0) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className={cn("flex items-center text-sm", className)}
    >
      <ol className="flex min-w-0 items-center gap-1.5">
        {crumbs.map((crumb, i) => {
          const isLast = i === crumbs.length - 1;
          return (
            <li key={crumb.href} className={cn("flex min-w-0 items-center gap-1.5", !isLast && "shrink-0")}>
              {i > 0 && (
                <ChevronRight
                  className="h-3.5 w-3.5 text-muted-foreground/60"
                  aria-hidden
                />
              )}
              {isLast ? (
                <span className="truncate font-semibold text-foreground">{crumb.label}</span>
              ) : (
                <Link
                  href={crumb.href}
                  className="font-medium text-muted-foreground transition-colors hover:text-primary"
                >
                  {crumb.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
