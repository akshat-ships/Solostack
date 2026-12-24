import { chosenSet, products, tools, type Slug, type Tool } from "./catalog";

// Tools inside a product keep their own address, so old links still land on them.
const places = [...products, ...tools];

const setPath = "/dashboard/products?set=";
export const setHref = (ids: readonly Slug[]) => setPath + ids.join(",");

// Only known destinations survive setup. A client link contains an opaque id.
// The target page checks access again in the current organization.
const invoiceStart = "/dashboard/invoices/new";
// These actions still run under the business setup boundary. Keep this
// list exact so a nested URL or arbitrary query cannot become a return target.
export const setupActions = [
  invoiceStart,
  "/dashboard/invoices/recurring",
  "/dashboard/invoices/recurring/new",
  "/dashboard/invoices/tds",
  "/dashboard/collectant/bank",
  "/dashboard/compliance/barter",
  "/dashboard/organizations/new",
] as const;

const invoiceRecord =
  /^\/dashboard\/invoices\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/edit)?$/i;
const invoiceClient =
  /^\/dashboard\/invoices\/new\?client=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
export function invoiceForClient(id: string) {
  const href = invoiceStart + "?client=" + id;
  return invoiceClient.test(href) ? href : invoiceStart;
}

// Never redirect to a free-form value submitted with an onboarding form.
export function productChoice(value: unknown) {
  if (typeof value !== "string") return;
  if (
    (value.startsWith(invoiceStart + "?client=") && invoiceClient.test(value)) ||
    (value.startsWith("/dashboard/invoices/") && invoiceRecord.test(value))
  )
    return { name: "Invoices", href: value };
  const action = setupActions.find((path) => path === value);
  if (action) {
    const parent = places.find((p) => action.startsWith(p.href + "/"));
    if (parent) return { name: parent.name, href: action };
  }
  const product = places.find((p) => p.href === value);
  if (product) return { name: product.name, href: product.href };
  if (value === "/dashboard/products") return { name: "My products", href: value };
  const suggestion = places.find((p) => value === "/dashboard/products?product=" + p.slug);
  if (suggestion) return { name: suggestion.name + " bundle", href: value };
  const chosen = value.startsWith(setPath) ? chosenSet(value.slice(setPath.length)) : undefined;
  if (chosen) return { name: "Your products", href: setHref(chosen) };
}

// Every product has a membership-only entrance. Setup belongs to the
// specific action that needs a business identity, never to a whole bundle.
export function standaloneTarget(value: unknown) {
  const target = productChoice(value)?.href;
  if (!target) return;
  if (target.split("?")[0] === "/dashboard/products" || places.some((p) => p.href === target))
    return target;
}

// These two workspaces offer setup explicitly from inside their landing page.
export function offersBusinessSetup(path: unknown) {
  return path === "/dashboard/compliance" || path === "/dashboard/invoices";
}

export function businessSetupTarget(path: unknown) {
  const choice = productChoice(path);
  const step = "/onboarding/business";
  return choice && (!standaloneTarget(path) || offersBusinessSetup(choice.href))
    ? step + "?next=" + encodeURIComponent(choice.href)
    : step;
}

// Called only with an existing, sanitized auth destination. Non-product
// routes, including client access and admin, keep their existing handling.
export function afterAuth(destination: string) {
  const choice = productChoice(destination);
  if (!choice) return destination;
  return standaloneTarget(choice.href) ?? "/onboarding?next=" + encodeURIComponent(choice.href);
}
export function afterSetup(value: unknown) {
  return productChoice(value)?.href ?? "/dashboard";
}
export function productEntry(href: string, signedIn: boolean) {
  return signedIn ? afterAuth(href) : "/signup?next=" + encodeURIComponent(href);
}

export const productPages = {
  "/features/client-management": "clients",
  "/features/analytics": "pulse",
  "/features/client-portal": "portal",
  "/features/invoicing": "invoices",
  "/features/ai": "products",
  "/features/projects": "projects",
  "/features/contracts": "contracts",
  "/features/gst": "compliance",
  "/features/payments": "collectant",
  "/tools/gst-calculator": "invoices",
  "/tools/freelance-rate-calculator": "negotiator",
  "/tools/late-payment-interest-calculator": "collectant",
} as const satisfies Record<string, Slug | Tool["slug"] | "products">;

export function pageSignup(pathname: keyof typeof productPages) {
  return productEntry("/dashboard/" + productPages[pathname], false);
}

// The entry point follows the page, including when a visitor takes the
// header login path instead of the main product button.
export function marketingTarget(pathname: string) {
  if (Object.hasOwn(productPages, pathname)) {
    return "/dashboard/" + productPages[pathname as keyof typeof productPages];
  }
  if (pathname === "/products" || pathname === "/tools") return "/dashboard/products";
  if (pathname === "/demo") return "/dashboard/collectant";
  return products.find((p) => "/products/" + p.slug === pathname)?.href;
}
