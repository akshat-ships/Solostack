import type { Metadata } from "next";
import { Section } from "@/components/marketing/section";
import { Reveal } from "@/components/marketing/motion";
import { ToolHero, ToolFooter } from "@/features/tools/tool-page";
import { LatePaymentCalculator } from "@/features/tools/late-payment-calculator";
import { getToolMeta } from "@/features/tools/types";
import { siteConfig } from "@/config/site";

const meta = getToolMeta("late-payment-interest-calculator")!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.tagline,
  alternates: { canonical: "/tools/late-payment-interest-calculator" },
  openGraph: {
    title: "Late payment interest calculator",
    description: meta.tagline,
    url: `${siteConfig.url}/tools/late-payment-interest-calculator`,
  },
};

export default function LatePaymentCalculatorPage() {
  return (
    <>
      <ToolHero
        eyebrow={meta.eyebrow}
        title={meta.title}
        tagline={meta.tagline}
      />
      <Section size="default" className="pb-10">
        <Reveal>
          <LatePaymentCalculator />
        </Reveal>
      </Section>
      <ToolFooter
        toolSlug={meta.slug}
        ctaHeadline="Follow up on an overdue payment."
        ctaSubheadline="Track the balance in Collectant, review a follow-up and record each payment as it arrives."
      />
    </>
  );
}
