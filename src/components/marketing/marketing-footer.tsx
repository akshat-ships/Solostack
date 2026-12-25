import Link from "next/link";
import { StackivoMark } from "@/components/brand/stackivo-logo";
import { siteConfig } from "@/config/site";
import { products } from "@/features/products/catalog";
import { isAgent } from "@/features/products/site-copy";
import type { MarketingAuthState } from "@/features/marketing/types";

const COLUMNS = [
  {
    heading: "Products",
    links: [
      { label: "Collectant", href: "/products/collectant" },
      { label: "Negotiator", href: "/products/negotiator" },
      { label: "Reviewer", href: "/products/reviewer" },
      { label: `All ${products.length} products`, href: "/products" },
    ],
  },
  {
    heading: "Run the work",
    links: products.filter((p) => !isAgent(p.slug)).map((p) => ({ label: p.name, href: "/products/" + p.slug })),
  },
  {
    heading: "Learn",
    links: [
      { label: "Free tools", href: "/tools" },
      { label: "Try Collectant", href: "/demo" },
      { label: "Guides", href: "/docs" },
      { label: "Blog", href: "/blog" },
      { label: "Compare", href: "/compare" },
    ],
  },
  {
    heading: "Stackivo",
    links: [
      { label: "About", href: "/about" },
      { label: "Early access", href: "/community" },
      { label: "Contact", href: "/contact" },
      { label: "What’s new", href: "/changelog" },
      { label: "Security", href: "/security" },
    ],
  },
];
const LEGAL = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Refund policy", href: "/refund-policy" },
];

export function MarketingFooter({ authState }: { authState: MarketingAuthState }) {
  const account = authState.isAuthenticated
    ? [{ label: "Dashboard", href: "/dashboard" }]
    : [
        { label: "Log in", href: "/login" },
        { label: "Client portal", href: "/portal-access" },
      ];
  return (
    <footer className="mx-auto mt-16 w-full max-w-[1240px] px-5 pb-10 sm:mt-20">
      <div className="grid grid-cols-2 gap-x-6 gap-y-9 border-t pt-10 md:grid-cols-4 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
        <div className="col-span-2 md:col-span-4 lg:col-span-1">
          <Link href="/" aria-label="Stackivo home" className="inline-block">
            <StackivoMark className="size-9" />
          </Link>
          <p className="mt-3 max-w-56 text-sm text-muted-foreground">
            Made in India for freelancers, creators and small agencies.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.heading} aria-label={col.heading}>
            <h2 className="font-sans text-sm font-semibold">{col.heading}</h2>
            <ul className="mt-1">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-10 items-center text-sm text-muted-foreground hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t pt-4 text-sm text-muted-foreground">
        <p>
          © {new Date().getFullYear()} {siteConfig.name}
        </p>
        <ul className="flex flex-wrap gap-x-5">
          {[...LEGAL, ...account].map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="inline-flex min-h-11 items-center hover:text-foreground">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
