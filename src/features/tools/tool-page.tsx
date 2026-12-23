import { marketingTarget, productEntry } from "@/features/products/destination";
import { products } from "@/features/products/catalog";
import Link from "next/link";
import { ArrowRight, Zap } from "lucide-react";
import { CrewBand, siteLink, siteTitle } from "@/components/marketing/site";
import type { CrewPose } from "@/features/crew/crew";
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
  title: string;
  tagline: string;
}

export function ToolHero({ title, tagline }: ToolHeroProps) {
  return (
    <div className="mx-auto w-full max-w-[1240px] px-5 pt-6">
      <Link href="/tools" className={siteLink}>
        All free tools
      </Link>
      <h1 className={siteTitle + " mt-1"}>{title}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{tagline}</p>
    </div>
  );
}

const bandPose: Record<string, CrewPose> = {
  "freelance-rate-calculator": "negotiator-done",
  "gst-calculator": "ivo-paper",
  "late-payment-interest-calculator": "collectant-ask",
};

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
    <div className="mx-auto w-full max-w-[1240px] space-y-12 px-5">
      <CrewBand
        pose={bandPose[toolSlug] ?? "ivo-paper"}
        title={ctaHeadline}
        text={ctaSubheadline}
        href={action.href}
        cta={action.label}
        track={`tool_${toolSlug}_signup`}
      />
      <div className="flex flex-wrap items-center justify-between gap-5 border-t pt-8">
        <div>
          <p className="font-semibold">Get one practical India-freelancer tip a month.</p>
          <p className="text-sm text-muted-foreground">
            Pricing, GST changes and contract templates. No spam.
          </p>
        </div>
        <NewsletterForm
          source={`tool_${toolSlug}`}
          ctaLabel="Subscribe"
          successLabel="Subscribed. Talk soon."
        />
      </div>
    </div>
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
    <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-2.5">
        <Zap className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        <p className="min-w-0 break-words text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{resultLine}</span>
          {" — "}
          {ctaText}
        </p>
      </div>
      <Button asChild className="shrink-0">
        <Link href={action.href}>
          {action.label} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </Button>
    </div>
  );
}
