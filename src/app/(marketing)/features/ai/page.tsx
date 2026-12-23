import { pageSignup } from "@/features/products/destination";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/marketing/page-hero";
import { CrewBand } from "@/components/marketing/site";
import { Section, SectionHeading, RuledColumns, RuledColumn } from "@/components/marketing/section";
import { siteConfig } from "@/config/site";
import { Sparkles, Zap, Shield, Brain, MessageSquare, Clock } from "lucide-react";

export const metadata: Metadata = {
  title: "Ivo AI Assistant · Stackivo Feature",
  description: "Your freelance business copilot — create invoices, contracts, proposals, track time, manage clients, and get answers. Works inside Stackivo.",
  alternates: { canonical: "/features/ai" },
  openGraph: {
    title: "Ivo AI Assistant · Stackivo Feature",
    description: "Your freelance business copilot — create invoices, contracts, proposals, track time, manage clients, and get answers. Works inside Stackivo.",
    url: `${siteConfig.url}/features/ai`,
  },
};

const BENEFITS = [
  { icon: Sparkles, title: "Natural language → structured docs", desc: "Say 'Create invoice for Acme Corp for 20 hours at ₹5000/hr' → Ivo drafts it with GST, line items, and client details filled." },
  { icon: Zap, title: "Full workflow automation", desc: "Create invoices, contracts, proposals, clients, projects, time entries, meetings — all through chat. No forms to hunt for." },
  { icon: Brain, title: "Context-aware answers", desc: "Ask 'Who owes me money?' → Ivo reads your actual invoices. 'What's my avg project margin?' → calculates from real data." },
  { icon: Shield, title: "Privacy-first, no training on your data", desc: "Your data never leaves your workspace. Ivo uses Groq for inference only — no training, no retention beyond session." },
  { icon: MessageSquare, title: "Drafting support (not just facts)", desc: "Payment reminders, proposal follow-ups, client emails, contract clauses — Ivo writes, you approve." },
  { icon: Clock, title: "Proactive nudges", desc: "Ivo surfaces overdue invoices, unbilled time, expiring contracts, quiet proposals — and offers one-click action." },
];

const WORKFLOWS = [
  {
    title: "Create invoice in 30 seconds",
    steps: ["Type: 'Invoice Acme Corp for 15h at ₹6000/hr'", "Ivo: confirms client, shows draft with GST", "Click 'Send' → done"],
  },
  {
    title: "Get paid insights",
    steps: ["Ask: 'Who hasn't paid this month?'", "Ivo: lists overdue invoices with amounts", "Click 'Send reminders' → Ivo drafts emails"],
  },
  {
    title: "Draft contract from chat",
    steps: ["Say: 'NDA for new client Beta Ltd'", "Ivo: picks template, fills client/project", "Review → send for e-signature"],
  },
];

const FAQS = [
  {
    q: "Is my data used to train AI models?",
    a: "No. Your data never leaves your Stackivo workspace. Ivo uses Groq for inference only — no training, no retention beyond the conversation session. Your invoices, clients, contracts stay private.",
  },
  {
    q: "What can Ivo actually do vs. just answer?",
    a: "Ivo can CREATE: invoices, contracts, proposals, clients, projects, time entries, meetings, questionnaires. It can READ: invoices, clients, projects, time, revenue. It can DRAFT: emails, reminders, contract clauses. It CANNOT: send money, delete data, or act without your explicit approval.",
  },
  {
    q: "Does Ivo work on mobile?",
    a: "Yes. The Ivo panel works on mobile web and PWA. Voice input is on the roadmap. All creation workflows (pickers, confirmations) are touch-optimized.",
  },
  {
    q: "What AI model does Ivo use?",
    a: "Ivo uses Groq-hosted open-weight models (currently GPT-OSS 120B) for fast, structured inference. Local rule-based fallbacks work offline for core workflows.",
  },
  {
    q: "Is there a usage limit?",
    a: "Availability depends on the tool and workspace configuration. Check the message in the workspace if a request is unavailable.",
  },
];

export default function AIFeaturePage() {
  return (
    <>
      <PageHero title={<>Ivo AI Assistant</>} subtitle={<>Your freelance business copilot: create invoices, contracts, proposals, track time, manage clients, and get answers. Works inside Stackivo.</>}>
        <div className="mt-2 flex flex-wrap gap-2.5">
          <Button asChild size="lg">
            <Link href={pageSignup("/features/ai")}>Get started</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/demo">Try a sample case</Link>
          </Button>
        </div>
      </PageHero>
      <Section size="default" id="benefits">
        <SectionHeading title="Why Ivo" subtitle="Not a chatbot. A copilot that does the work." />
        <RuledColumns cols={3}>
          {BENEFITS.map((b) => (
            <RuledColumn key={b.title} title={b.title} index={b.icon}>
              <p className="text-muted-foreground">{b.desc}</p>
            </RuledColumn>
          ))}
        </RuledColumns>
      </Section>

      <Section size="default" id="workflows">
        <SectionHeading title="Real freelancer workflows" subtitle="From 'create invoice' to done in seconds." />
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
          title="Ready for a copilot that actually works?"
          text="Choose the tools you need during early access."
          href={pageSignup("/features/ai")}
          cta="Get started"
          track="feature_page"
        />
      </div>
    </>
  );
}
