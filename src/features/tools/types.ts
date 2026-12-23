/**
 * Shared types for the free public calculators under `/tools`.
 *
 * Calculators live at marketing-route paths and are intentionally
 * standalone — no auth, no database, pure client-side math. Each
 * one ends with a "Continue inside Stackivo" CTA that funnels into
 * /signup attributed via `data-cta` so PostHog tracks tool → signup
 * conversion.
 */

export interface ToolMeta {
  /** Slug used in the URL: `/tools/<slug>` */
  slug: string;
  /** Title used in the listing card + the page H1. */
  title: string;
  /** Short tagline shown on the listing card and in metadata description. */
  tagline: string;
  /** Optional eyebrow shown above the H1. */
  eyebrow?: string;
  /** Lucide icon name (rendered from a small icon map in the index page). */
  icon: "Calculator" | "FileText" | "Clock";
  /** What real problem this calculator solves, in one sentence. */
  helps: string;
}

export const TOOLS: readonly ToolMeta[] = [
  {
    slug: "freelance-rate-calculator",
    title: "What should I charge an hour?",
    tagline:
      "Change any number. No sign up, nothing saved.",
    eyebrow: "Pricing",
    icon: "Calculator",
    helps:
      "From what you want to take home, your costs and the hours you can really bill.",
  },
  {
    slug: "gst-calculator",
    title: "How much GST do I add?",
    tagline:
      "Type a price and pick a rate.",
    eyebrow: "Tax",
    icon: "FileText",
    helps:
      "Add it to a price or take it out of one, and see how it splits.",
  },
  {
    slug: "late-payment-interest-calculator",
    title: "What is late payment costing me?",
    tagline:
      "Use the late fee in your own agreement.",
    eyebrow: "Recovery",
    icon: "Clock",
    helps:
      "Turn days late into rupees, using the rate in your own agreement.",
  },
] as const;

export function getToolMeta(slug: string): ToolMeta | undefined {
  return TOOLS.find((t) => t.slug === slug);
}
