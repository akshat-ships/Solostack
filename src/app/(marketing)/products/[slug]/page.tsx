import Link from "next/link";
import { getMarketingAuthState } from "@/features/marketing/auth-state";
import { afterAuth } from "@/features/products/destination";
import { buildLoginRedirect } from "@/features/auth/routes";
import { CollectantExample } from "@/features/products/collectant-example";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { products, lookup } from "@/features/products/catalog";
import { ProductMark } from "@/features/products/mark";

type Props = { params: Promise<{ slug: string }> };
export const generateStaticParams = () => products.map(({ slug }) => ({ slug }));
export async function generateMetadata({ params }: Props) {
  const p = lookup((await params).slug);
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
  const p = lookup((await params).slug);
  if (!p) notFound();
  const next = lookup(p.next)!;
  const { isAuthenticated } = await getMarketingAuthState();
  const entry = (href: string) => (isAuthenticated ? afterAuth(href) : buildLoginRedirect(href));
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-10">
      <Link
        href="/products"
        className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        All products
      </Link>
      <div className="grid items-center gap-10 py-10 lg:grid-cols-2 lg:gap-16 lg:py-14">
        <div className="space-y-6">
          <div className="flex items-center gap-3 font-semibold text-muted-foreground">
            <ProductMark product={p} />
            Stackivo / {p.category}
          </div>
          <h1 className="font-display [overflow-wrap:anywhere] text-4xl font-semibold tracking-tight sm:text-5xl">
            {p.name}
          </h1>
          <p className="text-xl leading-relaxed text-muted-foreground">{p.description}</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="lg">
              <Link href={entry(p.href)}>
                Open {p.name}
                <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={entry("/dashboard/products?product=" + p.slug)}>Build my bundle</Link>
            </Button>
          </div>
        </div>
        {p.slug === "collectant" ? (
          <CollectantExample />
        ) : (
          <ol className="divide-y rounded-lg border bg-card px-6 shadow-sm">
            {p.steps.map((step, i) => (
              <li key={step} className="flex items-start gap-5 py-7 text-lg">
                <span className="font-mono text-primary">0{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        )}
      </div>
      <Link
        className="mb-10 flex items-center gap-4 rounded-lg border bg-info-subtle p-5 hover:border-primary"
        href={"/products/" + next.slug}
      >
        <ProductMark product={next} />
        <div className="flex-1">
          <h2 className="font-semibold">Pair with {next.name}</h2>
          <p className="text-muted-foreground">{p.why}</p>
        </div>
        <ArrowRight className="size-5" />
      </Link>
    </div>
  );
}
