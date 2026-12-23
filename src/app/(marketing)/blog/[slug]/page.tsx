import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProsePage } from "@/components/marketing/prose-page";
import { CrewBand, siteLink } from "@/components/marketing/site";
import { NewsletterForm } from "@/components/marketing/newsletter-form";
import { POSTS, getPostBySlug } from "@/features/blog/posts";
import { siteConfig } from "@/config/site";

interface RouteParams {
  slug: string;
}

export function generateStaticParams(): RouteParams[] {
  return POSTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<RouteParams> }): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return { title: "Post not found" };
  return {
    title: `${post.title} · Stackivo`,
    description: post.description,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      title: post.title,
      description: post.description,
      url: `${siteConfig.url}/blog/${post.slug}`,
      type: "article",
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt ?? post.publishedAt,
    },
  };
}

export const dynamic = "force-static";

export default async function BlogPostPage({ params }: { params: Promise<RouteParams> }) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  // Compute "next post" link for end-of-post nav.
  const sorted = [...POSTS].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const idx = sorted.findIndex((p) => p.slug === post.slug);
  const next = idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : null;

  return (
    <>
      <ProsePage
        title={post.title}
        eyebrow={
          <div>
            <Link href="/blog" className={siteLink}>
              Blog
            </Link>
            <p className="mt-1 text-muted-foreground">
              {post.category.replace("&", "and")}, {formatDate(post.publishedAt)}, {post.readingMinutes}{" "}
              min read
            </p>
          </div>
        }
      >
        {post.body}

        {/* JSON-LD for SEO. Article schema, fully filled. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "BreadcrumbList",
                  itemListElement: [
                    { "@type": "ListItem", position: 1, name: "Home", item: siteConfig.url },
                    { "@type": "ListItem", position: 2, name: "Blog", item: `${siteConfig.url}/blog` },
                    {
                      "@type": "ListItem",
                      position: 3,
                      name: post.title,
                      item: `${siteConfig.url}/blog/${post.slug}`,
                    },
                  ],
                },
                {
                  "@type": "Article",
                  headline: post.title,
                  description: post.description,
                  author: {
                    "@type": "Organization",
                    name: siteConfig.name,
                    url: siteConfig.url,
                  },
                  publisher: {
                    "@type": "Organization",
                    name: siteConfig.name,
                    url: siteConfig.url,
                  },
                  datePublished: post.publishedAt,
                  dateModified: post.updatedAt ?? post.publishedAt,
                  mainEntityOfPage: `${siteConfig.url}/blog/${post.slug}`,
                },
              ],
            }),
          }}
        />
      </ProsePage>

      <div className="mx-auto mt-14 w-full max-w-[740px] space-y-10 px-5">
        <CrewBand
          pose="collectant-ask"
          title="Still waiting for a client to pay?"
          text="Bring one client. Collectant shows you the next message first."
          href="/products/collectant"
          cta="See Collectant"
          track={`blog_${post.slug}_collectant`}
        />
        <div className="flex flex-wrap items-center justify-between gap-5 border-t pt-8">
          <p className="font-semibold">Get one practical tip a month.</p>
          <NewsletterForm
            source={`blog_post_${post.slug}`}
            ctaLabel="Subscribe"
            successLabel="Subscribed. Talk soon."
          />
        </div>
        {next && (
          <Link
            href={`/blog/${next.slug}`}
            className="group flex items-center gap-4 rounded-tile border px-6 py-5 hover:border-primary"
          >
            <span className="flex-1">
              <span className="text-sm text-muted-foreground">Read next</span>
              <span className="block font-semibold">{next.title}</span>
            </span>
            <ArrowRight className="size-5 shrink-0" aria-hidden />
          </Link>
        )}
      </div>
    </>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
