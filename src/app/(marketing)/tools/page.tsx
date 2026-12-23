import type { Metadata } from "next";
import Link from "next/link";
import { Calculator, Clock, FileText } from "lucide-react";
import { CrewBand, SiteHeader, SitePage } from "@/components/marketing/site";
import { TOOLS } from "@/features/tools/types";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Free freelancer tools",
  description:
    "Free calculators for Indian freelancers — set your hourly rate, compute GST, and estimate interest on overdue invoices. Built by Stackivo.",
  alternates: { canonical: "/tools" },
  openGraph: {
    title: "Free freelancer tools by Stackivo",
    description:
      "Free calculators for Indian freelancers: hourly rate, GST, late-payment interest.",
    url: `${siteConfig.url}/tools`,
  },
};

export const dynamic = "force-static";

const ICONS = { Calculator, FileText, Clock } as const;

export default function ToolsIndexPage() {
  return (
    <SitePage>
      <div className="space-y-9">
        <SiteHeader title="Small sums, done for you" lead="No sign up. Nothing is saved." />
        <ul className="grid gap-4 md:grid-cols-3">
          {TOOLS.map((tool) => {
            const Icon = ICONS[tool.icon];
            return (
              <li key={tool.slug}>
                <Link
                  href={"/tools/" + tool.slug}
                  data-cta={"tools_index_" + tool.slug}
                  className="flex h-full flex-col gap-2.5 rounded-tile border p-6 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Icon
                    className={
                      "size-7 " +
                      (tool.eyebrow === "Pricing" ? "text-category-operations" : "text-category-money")
                    }
                    aria-hidden
                  />
                  <h2 className="font-sans text-lg font-semibold tracking-normal">{tool.title}</h2>
                  <p className="flex-1 text-muted-foreground">{tool.helps}</p>
                  <span className="font-semibold text-info-strong">Open it</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <CrewBand
        pose="collectant-work"
        title="Numbers done. Now the message."
        text="Collectant prepares the follow-up and shows it to you first."
        href="/demo"
        cta="Try a sample case"
        track="tools_index_demo"
      />
    </SitePage>
  );
}
