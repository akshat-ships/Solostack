import { pageSignup } from "@/features/products/destination";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/marketing/page-hero";
import { CrewBand } from "@/components/marketing/site";
import { Section, SectionHeading, RuledColumns, RuledColumn } from "@/components/marketing/section";
import { siteConfig } from "@/config/site";
import { TrendingUp, DollarSign, Clock, Users, FileText, Download } from "lucide-react";

export const metadata: Metadata = {
  title: "Business Analytics (Pulse) · Stackivo Feature",
  description: "Real-time business analytics — revenue, profitability, client concentration, GST reports, project margins. Built for Indian freelancers.",
  alternates: { canonical: "/features/analytics" },
  openGraph: {
    title: "Business Analytics (Pulse) · Stackivo Feature",
    description: "Real-time business analytics — revenue, profitability, client concentration, GST reports, project margins. Built for Indian freelancers.",
    url: `${siteConfig.url}/features/analytics`,
  },
};

const BENEFITS = [
  { icon: DollarSign, title: "Revenue analytics", desc: "Collected vs. invoiced vs. overdue. Monthly/quarterly/yearly. INR + multi-currency with locked FX." },
  { icon: TrendingUp, title: "Project profitability", desc: "Revenue vs. time cost per project. Margin %, hours efficiency. Know which projects pay." },
  { icon: Users, title: "Client concentration", desc: "Top clients by revenue, invoice count, lifetime value. Identify dependency risk." },
  { icon: Clock, title: "Time analytics", desc: "Billable vs. non-billable hours. Utilization rate. Average rate. Projected vs. actual." },
  { icon: FileText, title: "GST reports", desc: "GSTR-1 ready CSV. B2B/B2C/Export breakdown. HSN/SAC summary. TDS summary. Ready for CA." },
  { icon: Download, title: "Export everything", desc: "CSV export for revenue, projects, clients, time entries, invoices. Bring your own BI." },
];

const WORKFLOWS = [
  {
    title: "Monthly review",
    steps: ["Open Pulse → Revenue tab", "Check collected vs. invoiced", "Drill into overdue clients"],
  },
  {
    title: "Project health check",
    steps: ["Projects → Profitability", "Sort by margin %", "Flag low-margin projects for repricing"],
  },
  {
    title: "Quarterly GST prep",
    steps: ["Pulse → GST Report", "Select quarter → Export CSV", "Send to CA or upload to portal"],
  },
];

const FAQS = [
  {
    q: "Can I use Pulse during early access?",
    a: "Yes. Open Pulse from the product catalogue to review your invoice and project data.",
  },
  {
    q: "Can I export data for my own analysis?",
    a: "Yes. Every report has a CSV export button. You can export revenue, projects, clients, time entries, invoices, and payments for your own BI tools.",
  },
  {
    q: "Does Pulse handle multi-currency correctly?",
    a: "Yes. Revenue shown in INR (locked FX at invoice date) and original currency. FX gain/loss tracked separately. No hidden conversion errors.",
  },
  {
    q: "Can I see which clients are most profitable?",
    a: "Yes. Client concentration report shows revenue, invoice count, average value, and lifetime value per client. Sort by any column.",
  },
];

export default function AnalyticsFeaturePage() {
  return (
    <>
      <PageHero title={<>Business Analytics (Pulse)</>} subtitle={<>Real-time business analytics: revenue, profitability, client concentration, GST reports, project margins. Built for Indian freelancers.</>}>
        <div className="mt-2 flex flex-wrap gap-2.5">
          <Button asChild size="lg">
            <Link href={pageSignup("/features/analytics")}>Get started</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/demo">Try a sample case</Link>
          </Button>
        </div>
      </PageHero>
      <Section size="default" id="benefits">
        <SectionHeading title="Why Stackivo Pulse" subtitle="Your business, in numbers you can trust." />
        <RuledColumns cols={3}>
          {BENEFITS.map((b) => (
            <RuledColumn key={b.title} title={b.title} index={b.icon}>
              <p className="text-muted-foreground">{b.desc}</p>
            </RuledColumn>
          ))}
        </RuledColumns>
      </Section>

      <Section size="default" id="workflows">
        <SectionHeading title="Real freelancer workflows" subtitle="Numbers that drive decisions." />
        <RuledColumns cols={3}>
          {WORKFLOWS.map((w, i) => (
            <RuledColumn key={w.title} index={String(i + 1)} title={w.title}>
              <ol className="space-y-2 text-muted-foreground">
                {w.steps.map((step, si) => (
                  <li key={si} className="flex items-start gap-2">
                    <span className="shrink-0">{String(si + 1)}.</span>
                    {step}
                  </li>
                ))}
              </ol>
            </RuledColumn>
          ))}
        </RuledColumns>
      </Section>

      <Section size="default" id="faq">
        <dl className="max-w-[860px]">
          {FAQS.map((f, i) => (
            <div key={i} className="border-t py-5">
              <dt className="text-lg font-semibold">{f.q}</dt>
              <dd className="mt-1.5 text-muted-foreground">{f.a}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <div className="mx-auto w-full max-w-[1240px] px-5 pb-6">
        <CrewBand
          pose="ivo-point"
          title="Ready to understand your business?"
          text="Choose the tools you need during early access."
          href={pageSignup("/features/analytics")}
          cta="Get started"
          track="feature_page"
        />
      </div>
    </>
  );
}