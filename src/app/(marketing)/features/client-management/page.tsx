import { pageSignup } from "@/features/products/destination";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/marketing/page-hero";
import { CrewBand } from "@/components/marketing/site";
import { Section, SectionHeading, RuledColumns, RuledColumn } from "@/components/marketing/section";
import { siteConfig } from "@/config/site";
import { Users, Building2, Tag, Shield, FileText, Search } from "lucide-react";

export const metadata: Metadata = {
  title: "Client Management · Stackivo Feature",
  description: "Manage every client in one place — contact details, GSTIN, billing history, projects, contracts, and communication. Built for Indian freelancers.",
  alternates: { canonical: "/features/client-management" },
  openGraph: {
    title: "Client Management · Stackivo Feature",
    description: "Manage every client in one place — contact details, GSTIN, billing history, projects, contracts, and communication.",
    url: `${siteConfig.url}/features/client-management`,
  },
};

const BENEFITS = [
  { icon: Users, title: "Unified client profiles", desc: "Contact info, GSTIN, PAN, billing address, currency, locale, and notes in one place." },
  { icon: Tag, title: "GST-aware from day one", desc: "GSTIN validation, state code, GST registration status — used automatically for invoice tax calculation." },
  { icon: Building2, title: "Company + individual support", desc: "Track both the person and their business — separate fields for name, company, GSTIN, PAN." },
  { icon: FileText, title: "Complete history timeline", desc: "Every invoice, contract, proposal, project, payment, and message in one chronological feed." },
  { icon: Search, title: "Smart search & filters", desc: "Find clients by name, email, company, GSTIN, state, or custom tags in milliseconds." },
  { icon: Shield, title: "Row-level security", desc: "Each client belongs to you — RLS guarantees no other user can ever access your client data." },
];

const WORKFLOWS = [
  {
    title: "Lead → Client",
    steps: ["Capture via lead form or manual entry", "GSTIN auto-validated on save", "Auto-create from Ivo: 'Add client Acme Corp'"],
  },
  {
    title: "Client → Project",
    steps: ["Attach projects with milestones", "Track time per project", "Auto-generate invoices from tracked time"],
  },
  {
    title: "Client → Contract",
    steps: ["Pick client → contract pre-fills", "E-signature via public link", "Signed contract auto-attached to client"],
  },
];

const FAQS = [
  {
    q: "Can I import clients from CSV?",
    a: "Yes. Stackivo supports CSV import with columns for name, email, company, phone, GSTIN, address, and custom fields.",
  },
  {
    q: "Does Stackivo validate GSTIN automatically?",
    a: "Yes. When you enter a GSTIN, Stackivo validates the format, checksum, and state code in real-time. Invalid GSTINs are flagged before save.",
  },
  {
    q: "Can I track both individual freelancers and companies?",
    a: "Yes. Each client has separate fields for individual name, business name, GSTIN, PAN, and registration type (individual, proprietorship, LLP, private limited, etc.).",
  },
  {
    q: "Do I have to create a client before tracking an overdue payment?",
    a: "No. You can start in Collectant with the unpaid work and add a full client record later.",
  },
];

export default function ClientManagementFeaturePage() {
  return (
    <>
      <PageHero title={<>Client Management</>} subtitle={<>One source of truth for every client: contact details, GST compliance, billing history, projects, contracts, and communication. Built for Indian freelancers from the ground up.</>}>
        <div className="mt-2 flex flex-wrap gap-2.5">
          <Button asChild size="lg">
            <Link href={pageSignup("/features/client-management")}>Get started</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/demo">Try a sample case</Link>
          </Button>
        </div>
      </PageHero>
      <Section size="default" id="benefits">
        <SectionHeading
          title="Why Stackivo client management"
          subtitle="Not just a contact list — a freelancer's command center."
        />
        <RuledColumns cols={3}>
          {BENEFITS.map((b) => (
            <RuledColumn
              key={b.title}
              title={b.title}
              index={b.icon}
            >
              <p className="text-muted-foreground">{b.desc}</p>
            </RuledColumn>
          ))}
        </RuledColumns>
      </Section>

      <Section size="default" id="workflows">
        <SectionHeading
          title="Real freelancer workflows"
          subtitle="How client management connects to everything else."
        />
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
        <SectionHeading
          title="Common questions"
          subtitle="Factual answers."
        />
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
          title="Ready to manage clients properly?"
          text="Choose the tools you need during early access."
          href={pageSignup("/features/client-management")}
          cta="Get started"
          track="feature_page"
        />
      </div>
    </>
  );
}