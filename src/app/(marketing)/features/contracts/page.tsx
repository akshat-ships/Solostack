import { pageSignup } from "@/features/products/destination";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/marketing/page-hero";
import { CrewBand } from "@/components/marketing/site";
import { Section, SectionHeading, RuledColumns, RuledColumn } from "@/components/marketing/section";
import { siteConfig } from "@/config/site";
import { FileText, PenTool, Shield, Users, Clock, CheckCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Contracts & E-Signature · Stackivo Feature",
  description: "Create, send, and e-sign contracts legally in India. Freelancer-specific templates, public signing links, and contract-to-invoice workflow.",
  alternates: { canonical: "/features/contracts" },
  openGraph: {
    title: "Contracts & E-Signature · Stackivo Feature",
    description: "Create, send, and e-sign contracts legally in India. Freelancer-specific templates, public signing links, and contract-to-invoice workflow.",
    url: `${siteConfig.url}/features/contracts`,
  },
};

const BENEFITS = [
  { icon: FileText, title: "Freelancer-specific templates", desc: "MSA, SOW, NDA, retainer, fixed-price, hourly — written for Indian freelancers, not generic legalese." },
  { icon: PenTool, title: "Visual editor with variables", desc: "Rich-text editor with client/project merge fields ({{client.name}}, {{project.rate}}, {{milestone.due}}). Live preview." },
  { icon: Shield, title: "Legally valid e-signature (India)", desc: "IT Act 2000 compliant. Draw, type, or upload signature. Audit trail with IP, timestamp, device info." },
  { icon: Users, title: "Multi-party signing", desc: "Sequential or parallel signing. Client signs first, you countersign, or both sign independently." },
  { icon: Clock, title: "Public signing links", desc: "No login required for clients. One-click link works on mobile. Real-time status: sent → viewed → signed." },
  { icon: CheckCheck, title: "Contract → Invoice", desc: "Signed contract auto-generates invoice per milestones or schedule. No manual re-entry." },
];

const WORKFLOWS = [
  {
    title: "Create → Send → Sign",
    steps: ["Pick template or start blank", "Merge fields auto-fill from client/project", "Send via public link (no login for client)"],
  },
  {
    title: "Client signs",
    steps: ["Client opens link on any device", "Draw/type/upload signature", "Audit trail: IP, timestamp, device recorded"],
  },
  {
    title: "Signed → Invoice",
    steps: ["Contract status → Signed", "Milestones auto-generate invoices", "Or manual: one-click 'Create invoice from contract'"],
  },
];

const FAQS = [
  {
    q: "Are e-signatures legally valid in India?",
    a: "Yes. Stackivo's e-signature complies with the Information Technology Act, 2000. The audit trail (IP, timestamp, device, signature image) provides admissible evidence under Section 65B of the Indian Evidence Act.",
  },
  {
    q: "Can I upload my own contract template?",
    a: "Yes. You can create custom templates in the visual editor, save them, and reuse. Templates support merge fields for client, project, and custom variables.",
  },
  {
    q: "Does the client need a Stackivo account to sign?",
    a: "No. Public signing links work without login. The client opens the link, reviews, signs, and submits — all in the browser.",
  },
  {
    q: "Can I require multiple signers?",
    a: "Yes. You can set sequential or parallel signing order. Each signer gets their own link and audit trail entry.",
  },
  {
    q: "What happens after a contract is signed?",
    a: "The signed PDF is stored with audit trail. You can auto-generate invoices from contract milestones or create invoices manually with one click.",
  },
];

export default function ContractsFeaturePage() {
  return (
    <>
      <PageHero title={<>Contracts & E-Signature</>} subtitle={<>Create, send, and e-sign contracts legally in India. Freelancer-specific templates, public signing links, and contract-to-invoice workflow.</>}>
        <div className="mt-2 flex flex-wrap gap-2.5">
          <Button asChild size="lg">
            <Link href={pageSignup("/features/contracts")}>Get started</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/demo">Try a sample case</Link>
          </Button>
        </div>
      </PageHero>
      <Section size="default" id="benefits">
        <SectionHeading title="Why Stackivo contracts" subtitle="Built for freelancers, not lawyers." />
        <RuledColumns cols={3}>
          {BENEFITS.map((b) => (
            <RuledColumn key={b.title} title={b.title} index={b.icon}>
              <p className="text-muted-foreground">{b.desc}</p>
            </RuledColumn>
          ))}
        </RuledColumns>
      </Section>

      <Section size="default" id="workflows">
        <SectionHeading title="Real freelancer workflows" subtitle="From template to signed contract to invoice." />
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
          title="Ready to send contracts that get signed?"
          text="Choose the tools you need during early access."
          href={pageSignup("/features/contracts")}
          cta="Get started"
          track="feature_page"
        />
      </div>
    </>
  );
}