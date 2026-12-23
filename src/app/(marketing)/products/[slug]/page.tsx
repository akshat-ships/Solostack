import { notFound } from "next/navigation";
import { getMarketingAuthState } from "@/features/marketing/auth-state";
import { products, lookup } from "@/features/products/catalog";
import { isAgent, parts } from "@/features/products/site-copy";
import { AgentPage, ItemPage, PartPage } from "@/features/products/site-pages";

type Props = { params: Promise<{ slug: string }> };
export const generateStaticParams = () => [...products, ...parts].map(({ slug }) => ({ slug }));
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const part = parts.find((item) => item.slug === slug);
  if (part) {
    const text = { title: part.title + " · Stackivo", description: part.lead };
    return {
      title: part.title,
      description: part.lead,
      alternates: { canonical: "/products/" + slug },
      openGraph: { ...text, siteName: "Stackivo", url: "/products/" + slug, images: ["/opengraph-image"] },
      twitter: { ...text, card: "summary_large_image" as const, images: ["/twitter-image"] },
    };
  }
  const p = lookup(slug);
  if (!p) notFound();
  const url = "/products/" + p.slug;
  const summary = {
    title: p.name + " · Stackivo",
    description: p.description,
    images: [{ url: url + "/share", alt: p.name + " by Stackivo", width: 1200, height: 630 }],
  };
  return {
    title: p.name,
    description: p.description,
    alternates: { canonical: url },
    openGraph: { ...summary, siteName: "Stackivo", url },
    twitter: { ...summary, card: "summary_large_image" as const },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const { isAuthenticated: signedIn } = await getMarketingAuthState();
  const part = parts.find((item) => item.slug === slug);
  if (part) return <PartPage part={part} signedIn={signedIn} />;
  const p = lookup(slug);
  if (!p) notFound();
  if (isAgent(p.slug)) return <AgentPage slug={p.slug} signedIn={signedIn} />;
  return <ItemPage product={p} signedIn={signedIn} />;
}
