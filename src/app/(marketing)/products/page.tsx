import Link from "next/link";
import { CrewBand, SiteHeader, SitePage } from "@/components/marketing/site";
import { getMarketingAuthState } from "@/features/marketing/auth-state";
import { productEntry } from "@/features/products/destination";
import { ProductGlyph } from "@/features/products/mark";
import { products, toolsIn } from "@/features/products/catalog";
import { isAgent } from "@/features/products/site-copy";

const groups = [
  {
    title: "Three agents",
    when: "Start here if there’s a payment, an offer or terms on your mind.",
    items: products.filter((p) => isAgent(p.slug)),
  },
  {
    title: "The rest of the work",
    when: "Bill it, write it down, run it and see how it went.",
    items: products.filter((p) => !isAgent(p.slug)),
  },
];
const description =
  "Explore Stackivo workspaces for getting paid, agreeing terms and managing client work.";
export const metadata = {
  title: "Products",
  description,
  alternates: { canonical: "/products" },
  openGraph: {
    title: "Products · Stackivo",
    description,
    url: "/products",
    images: ["/opengraph-image"],
    siteName: "Stackivo",
  },
  twitter: {
    title: "Products · Stackivo",
    description,
    images: ["/twitter-image"],
    card: "summary_large_image" as const,
  },
};
export default async function Products() {
  const { isAuthenticated } = await getMarketingAuthState();
  return (
    <SitePage>
      <SiteHeader
        title={`${products.length} products. Start with one.`}
        lead="Each does one job and works on its own. Add another when the work asks for it."
      />
      <div className="space-y-12">
        {groups.map(({ title, when, items }) => (
          <section key={title} className="grid gap-x-12 gap-y-3 lg:grid-cols-[1fr_2.6fr]">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight">{title}</h2>
              <p className="mt-1.5 text-muted-foreground">{when}</p>
            </div>
            <ul className="grid content-start gap-x-8 sm:grid-cols-2">
              {items.map((p) => (
                <li key={p.slug} className="border-t">
                  <Link
                    href={"/products/" + p.slug}
                    className="group flex h-full gap-3.5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ProductGlyph product={p} className="mt-0.5" />
                    <span>
                      <strong className="font-semibold group-hover:text-primary">{p.name}</strong>
                      <span className="block text-muted-foreground">{p.description}</span>
                      {toolsIn(p.slug).length > 0 && (
                        <span className="mt-1 block text-sm text-muted-foreground">
                          Includes{" "}
                          {toolsIn(p.slug)
                            .map((t) => t.name)
                            .join(", ")}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <CrewBand
        pose="ivo-point"
        title="Not sure which one?"
        text="Tell Ivo what’s bothering you. You’ll get one suggestion, not a list."
        href={isAuthenticated ? "/dashboard/products" : productEntry("/dashboard/products", false)}
        cta="Ask Ivo"
        track="products_ask_ivo"
      />
    </SitePage>
  );
}
