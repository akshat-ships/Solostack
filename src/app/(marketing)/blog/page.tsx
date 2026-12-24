import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SitePage, siteHeading } from "@/components/marketing/site";
import type { CrewPose } from "@/features/crew/crew";
import { LiveCrew } from "@/features/crew/live-crew";
import { NewsletterForm } from "@/components/marketing/newsletter-form";
import { POSTS } from "@/features/blog/posts";
import type { BlogPost } from "@/features/blog/types";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Blog",
  description:
    "Honest, India-specific writing on freelancer pricing, GST, contracts, taxes, and cashflow. Written by the Stackivo team.",
  alternates: {
    canonical: "/blog",
    types: {
      "application/rss+xml": `${siteConfig.url}/feed.xml`,
    },
  },
  openGraph: {
    title: "Stackivo blog",
    description: "India-specific freelancer writing: pricing, GST, contracts, taxes, cashflow.",
    url: `${siteConfig.url}/blog`,
  },
};

export const dynamic = "force-static";

export default function BlogIndexPage() {
  const posts = [...POSTS].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const [featured, ...rest] = posts;

  return (
    <SitePage>
      <div className="space-y-9">
        <SiteHeader
          title="Practical writing for Indian freelancers"
          lead="Pricing, tax, contracts and cash flow, from the people building Stackivo."
        />
        <div>
          {featured && (
            <Link
              href={`/blog/${featured.slug}`}
              data-cta={`blog_index_${featured.slug}`}
              className="group flex flex-wrap items-center gap-x-10 gap-y-6 rounded-band bg-muted p-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-10"
            >
              <span className="flex flex-[1.5_1_320px] flex-col gap-3">
                <span className="text-muted-foreground">{meta(featured)}</span>
                <h2 className={siteHeading}>{featured.title}</h2>
                <span className="font-semibold text-info-strong group-hover:underline">Read it</span>
              </span>
              <LiveCrew pose={poses[featured.category]} className="size-[220px]" />
            </Link>
          )}
          <ul>
            {rest.map((p) => (
              <li key={p.slug} className="border-b">
                <Link
                  href={`/blog/${p.slug}`}
                  data-cta={`blog_index_${p.slug}`}
                  className="group flex flex-wrap justify-between gap-x-6 gap-y-1.5 py-6"
                >
                  <h2 className="flex-[1_1_420px] font-sans text-xl font-semibold tracking-normal group-hover:text-primary">
                    {p.title}
                  </h2>
                  <span className="text-muted-foreground">{meta(p)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <section className="flex flex-wrap items-center justify-between gap-5">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight">One practical tip a month</h2>
          <p className="mt-1.5 text-muted-foreground">
            Pricing, GST changes and contract templates. No spam.{" "}
            <Link href="/feed.xml" className="font-semibold text-info-strong hover:underline">
              Or follow by RSS
            </Link>
          </p>
        </div>
        <NewsletterForm source="blog_index" ctaLabel="Subscribe" successLabel="Subscribed. Talk soon." />
      </section>
    </SitePage>
  );
}

const poses: Record<BlogPost["category"], CrewPose> = {
  Pricing: "negotiator-work",
  "GST & Tax": "ivo-paper",
  Contracts: "reviewer-work",
  Workflow: "ivo-point",
  "Money & Cashflow": "collectant-work",
};

function meta(post: BlogPost) {
  const date = new Date(post.publishedAt).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return post.category.replace("&", "and") + ", " + date;
}
