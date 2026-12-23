import { pageSignup } from "@/features/products/destination";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/marketing/page-hero";
import { CrewBand } from "@/components/marketing/site";
import { Section, SectionHeading, RuledColumns, RuledColumn } from "@/components/marketing/section";
import { siteConfig } from "@/config/site";
import { Users, Shield, FileText, MessageSquare, CheckCheck, Globe } from "lucide-react";

export const metadata: Metadata = {
  title: "Client Portal · Stackivo Feature",
  description: "Share documents, approvals and project updates with each client in their own portal.",
  alternates: { canonical: "/features/client-portal" },
  openGraph: {
    title: "Client Portal · Stackivo Feature",
    description: "Share documents, approvals and project updates with each client in their own portal.",
    url: `${siteConfig.url}/features/client-portal`,
  },
};

const BENEFITS = [
  { icon: Users, title: "Dedicated client workspace", desc: "Each client gets their own portal — invoices, contracts, projects, files, messages, meetings in one place." },
  { icon: Shield, title: "White-label (Business)", desc: "Your logo, business name and favicon throughout. Clients see your brand, not Stackivo." },
  { icon: FileText, title: "Documents with approvals", desc: "Upload deliverables → client approves or requests revisions. Version history. Audit trail." },
  { icon: MessageSquare, title: "Threaded communication", desc: "Contextual messages on documents, invoices, projects. Email notifications. No email ping-pong." },
  { icon: CheckCheck, title: "Client approvals on deliverables", desc: "Submit work → client approves or requests revision. Status: submitted → under review → approved." },
  { icon: Globe, title: "Meetings + calendar sync", desc: "Schedule meetings in portal. Google Calendar sync. Google Meet links auto-generated. Reminders sent." },
];

const WORKFLOWS = [
  {
    title: "Invite → Collaborate",
    steps: ["Create portal → invite client via email", "Client sets password → accesses workspace", "All past invoices/contracts auto-appear"],
  },
  {
    title: "Deliver → Approve",
    steps: ["Upload deliverable in project", "Client notified → reviews in portal", "Approves or requests revision with comments"],
  },
  {
    title: "Communicate → Decide",
    steps: ["Threaded messages on any document", "Email notifications for both parties", "Searchable history, no lost emails"],
  },
];

const FAQS = [
  {
    q: "Do clients need a Stackivo account?",
    a: "Clients create a simple password on first visit. No subscription, no dashboard — just a clean portal for your shared work.",
  },
  {
    q: "Can I white-label the portal?",
    a: "Add a logo and brand colour in your workspace settings. Preview the portal to see what clients will see.",
  },
  {
    q: "Can clients pay invoices from the portal?",
    a: "Yes. Invoices show a 'Pay now' button with all enabled payment methods (UPI, Razorpay, Stripe, bank details).",
  },
  {
    q: "Can clients upload files?",
    a: "Clients can share briefs, assets and other project files in their portal.",
  },
  {
    q: "Is there a mobile app for clients?",
    a: "The portal is a PWA — works on mobile browsers, installable to home screen. Native mobile app is on the roadmap.",
  },
];

export default function ClientPortalFeaturePage() {
  return (
    <>
      <PageHero title={<>Client Portal</>} subtitle={<>Share documents, approvals and project updates with each client in their own portal.</>}>
        <div className="mt-2 flex flex-wrap gap-2.5">
          <Button asChild size="lg">
            <Link href={pageSignup("/features/client-portal")}>Get started</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/demo">Try a sample case</Link>
          </Button>
        </div>
      </PageHero>
      <Section size="default" id="benefits">
        <SectionHeading title="Why Stackivo client portal" subtitle="Your client experience, your brand." />
        <RuledColumns cols={3}>
          {BENEFITS.map((b) => (
            <RuledColumn key={b.title} title={b.title} index={b.icon}>
              <p className="text-muted-foreground">{b.desc}</p>
            </RuledColumn>
          ))}
        </RuledColumns>
      </Section>

      <Section size="default" id="workflows">
        <SectionHeading title="Real freelancer workflows" subtitle="From invite to approved deliverable." />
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
          title="Ready to wow your clients?"
          text="Choose the tools you need during early access."
          href={pageSignup("/features/client-portal")}
          cta="Get started"
          track="feature_page"
        />
      </div>
    </>
  );
}