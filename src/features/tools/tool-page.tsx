import { marketingTarget, productEntry } from "@/features/products/destination";
import { products } from "@/features/products/catalog";
import Link from "next/link";
import { ArrowRight, Zap } from "lucide-react";
import { Section } from "@/components/marketing/section";
import { PageHero } from "@/components/marketing/page-hero";
import { Reveal } from "@/components/marketing/motion";
import { Button } from "@/components/ui/button";
import { NewsletterForm } from "@/components/marketing/newsletter-form";

/**
 * Shared chrome for a /tools/<slug> page.
 *
 * Calculators consist of three vertically-stacked sections:
 *   - `<ToolHero/>`   — eyebrow / title / tagline (server-rendered)
 *   - `<ToolBody/>`   — the actual calculator UI (client component)
 *   - `<ToolFooter/>` — product action + newsletter capture (server)
 *
 * All three are pinned by the parent page; this file is just helpers
 * + the closing CTA component.
 */

interface ToolHeroProps {
  eyebrow?: string;
  title: string;
  tagline: string;
}

export function ToolHero({ eyebrow, title, tagline }: ToolHeroProps) {
  return (
    <PageHero
      eyebrow={eyebrow ? `Free tool · ${eyebrow}` : "Free tool"}
      title={title}
      subtitle={tagline}
    />
  );
}

function toolAction(toolSlug: string) {
  const href = marketingTarget("/tools/" + toolSlug) ?? "/dashboard/products";
  const product = products.find((item) => item.href === href);
  return { href: productEntry(href, false), label: product ? "Open " + product.name : "Get started" };
}

/**
 * Closing CTA shown after every calculator.
 *
 * Two complementary actions:
 *  - Primary: "Continue inside Stackivo" → /signup (the high-intent
 *    visitor who just got value from the tool is the best signup
 *    moment we have).
 *  - Secondary: newsletter capture for the visitor who isn't ready
 *    to sign up but wants to stay in touch.
 */
export function ToolFooter({
  toolSlug,
  ctaHeadline = "Use Stackivo to do the rest.",
  ctaSubheadline = "Choose a workspace for quotes, invoices or payment follow-ups.",
}: {
  toolSlug: string;
  ctaHeadline?: string;
  ctaSubheadline?: string;
}) {
  const action = toolAction(toolSlug);
  return (
    <>
      <Section size="default" className="pb-10 pt-12 sm:pt-14">
        <Reveal>
          <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border bg-card p-8 text-center shadow-sm sm:p-10">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-2xl">
              {ctaHeadline}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
              {ctaSubheadline}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg" className="h-11">
                <Link href={action.href} data-cta={`tool_${toolSlug}_signup`}>
                  {action.label} <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11">
                <Link href="/products" data-cta={`tool_${toolSlug}_products`}>
                  Explore products
                </Link>
              </Button>
            </div>
          </div>
        </Reveal>
      </Section>

      <Section size="default" className="pb-20">
        <Reveal>
          <div className="mx-auto max-w-xl rounded-lg border bg-muted/20 p-6 text-center">
            <p className="text-sm font-medium">
              Get one practical India-freelancer tip a month.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Pricing benchmarks, GST changes, contract templates. No spam.
            </p>
            <div className="mt-4 flex justify-center">
              <NewsletterForm
                source={`tool_${toolSlug}`}
                ctaLabel="Subscribe"
                successLabel="Subscribed. Talk soon."
              />
            </div>
          </div>
        </Reveal>
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Inline result CTA — rendered inside the calculator itself after a result
// is computed. Client-compatible (no server imports).
// ---------------------------------------------------------------------------

/**
 * A compact action strip shown immediately after the calculator result.
 * `resultLine` should be the key number from the calculation, e.g.
 * "Total invoice: ₹11,800" — it appears in the CTA copy to make it
 * feel contextual and immediate.
 */
export function ToolInlineCta({
  resultLine,
  ctaText,
  toolSlug,
}: {
  resultLine: string;
  ctaText: string;
  toolSlug: string;
}) {
  const action = toolAction(toolSlug);
  return (
    <div className="mt-5 flex flex-col gap-3 rounded-lg border border-primary/20 bg-primary/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-2.5">
        <Zap className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        <p className="min-w-0 break-words text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{resultLine}</span>
          {" — "}
          {ctaText}
        </p>
      </div>
      <Button asChild size="sm" className="min-h-11 shrink-0 gap-1.5 whitespace-nowrap">
        <Link href={action.href}>
          {action.label} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </Button>
    </div>
  );
}
