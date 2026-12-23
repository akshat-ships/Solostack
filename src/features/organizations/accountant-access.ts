/**
 * Which dashboard routes an accountant may open (Track 1.8). Pure.
 * Everything else redirects to the Compliance page. The database (0109)
 * enforces the same boundary; this keeps the UI from showing empty pages.
 */

export const ACCOUNTANT_HOME = "/dashboard/compliance";

const ALLOWED_PREFIXES = [
  "/dashboard/compliance",
  "/dashboard/invoices",
  "/dashboard/collections",
  "/dashboard/settings/profile",
  "/dashboard/settings/security",
  "/dashboard/settings/data",
  "/dashboard/settings/appearance",
  "/dashboard/settings/notifications",
  "/dashboard/organizations",
];

export function accountantCanOpen(pathname: string): boolean {
  if (/^\/dashboard\/invoices\/(new|[^/]+\/edit)(\/|$)/.test(pathname)) return false;
  if (/^\/dashboard\/collections\/import(\/|$)/.test(pathname)) return false;
  return ALLOWED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export const ACCOUNTANT_NAV_HREFS = new Set(["/dashboard/compliance", "/dashboard/invoices", "/dashboard/collections"]);
