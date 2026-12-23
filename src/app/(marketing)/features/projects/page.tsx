import { pageSignup } from "@/features/products/destination";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/marketing/page-hero";
import { CrewBand } from "@/components/marketing/site";
import { Section, SectionHeading, RuledColumns, RuledColumn } from "@/components/marketing/section";
import { siteConfig } from "@/config/site";
import { FolderKanban, Target, Clock, TrendingUp, Flag, Calculator } from "lucide-react";

export const metadata: Metadata = {
  title: "Project Management · Stackivo Feature",
  description: "Manage projects from proposal to payment — milestones, time tracking, billable rates, and profitability. Built for Indian freelancers.",
  alternates: { canonical: "/features/projects" },
  openGraph: {
    title: "Project Management · Stackivo Feature",
    description: "Manage projects from proposal to payment — milestones, time tracking, billable rates, and profitability.",
    url: `${siteConfig.url}/features/projects`,
  },
};

const BENEFITS = [
  { icon: FolderKanban, title: "Project workspaces", desc: "Each project gets its own space — milestones, files, time entries, contracts, and invoices in one view." },
  { icon: Target, title: "Milestone tracking", desc: "Define milestones with due dates, link to invoices, and track progress visually." },
  { icon: Clock, title: "Time tracking → invoice", desc: "Start/stop timer or manual entry. Billable hours auto-convert to invoice lines with rates." },
  { icon: Calculator, title: "Billable rates per project/task", desc: "Set hourly or fixed rates per project, task, or client. Override per time entry if needed." },
  { icon: TrendingUp, title: "Profitability at a glance", desc: "Revenue vs. time cost per project. Know which projects pay well and which don't." },
  { icon: Flag, title: "Status workflow", desc: "Lead → Planning → Active → On Hold → Completed → Archived. Custom statuses supported." },
];

const WORKFLOWS = [
  {
    title: "Proposal → Project",
    steps: ["Win proposal → auto-create project", "Milestones auto-generated from proposal", "Client portal access granted instantly"],
  },
  {
    title: "Active Project",
    steps: ["Track time against milestones", "Billable hours auto-queue for invoice", "Client sees progress in portal"],
  },
  {
    title: "Project → Invoice",
    steps: ["Unbilled time → one-click invoice", "Milestone completion → auto-invoice", "Revenue vs. cost tracked automatically"],
  },
];

const FAQS = [
  {
    q: "Can I track time without a project?",
    a: "Yes. Time entries can be standalone or linked to a project. Standalone entries can be invoiced directly or later assigned to a project.",
  },
  {
    q: "Can I set different rates for different tasks?",
    a: "Yes. Each time entry can have its own rate, or inherit the project default. You can also set client-specific rate cards.",
  },
  {
    q: "Can I see project profitability in real-time?",
    a: "Yes. The project dashboard shows revenue (invoiced + paid), time cost (hours × your internal rate), and margin — updated live.",
  },
  {
    q: "Can clients see project progress?",
    a: "Yes. The client portal shows milestones, time spent, deliverables, and allows approvals on submitted work.",
  },
];

export default function ProjectsFeaturePage() {
  return (
    <>
      <PageHero title={<>Project Management</>} subtitle={<>From proposal to payment: milestones, time tracking, billable rates, and profitability in one workspace. Built for Indian freelancers.</>}>
        <div className="mt-2 flex flex-wrap gap-2.5">
          <Button asChild size="lg">
            <Link href={pageSignup("/features/projects")}>Get started</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/demo">Try a sample case</Link>
          </Button>
        </div>
      </PageHero>
      <Section size="default" id="benefits">
        <SectionHeading title="Why Stackivo project management" subtitle="Not just tasks — the full freelancer lifecycle." />
        <RuledColumns cols={3}>
          {BENEFITS.map((b) => (
            <RuledColumn key={b.title} title={b.title} index={b.icon}>
              <p className="text-muted-foreground">{b.desc}</p>
            </RuledColumn>
          ))}
        </RuledColumns>
      </Section>

      <Section size="default" id="workflows">
        <SectionHeading title="Real freelancer workflows" subtitle="How projects connect to contracts, time, and invoices." />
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
        <SectionHeading title="Common questions" subtitle="Factual answers." />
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
          title="Ready to manage projects properly?"
          text="Choose the tools you need during early access."
          href={pageSignup("/features/projects")}
          cta="Get started"
          track="feature_page"
        />
      </div>
    </>
  );
}