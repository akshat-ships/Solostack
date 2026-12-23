import { pageSignup } from "@/features/products/destination";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/marketing/page-hero";
import { CrewBand } from "@/components/marketing/site";
import { Section, SectionHeading, RuledColumns, RuledColumn } from "@/components/marketing/section";
import { siteConfig } from "@/config/site";
import { FileText, Calculator, Globe, Repeat, Download, Zap } from "lucide-react";

export const metadata: Metadata = {
  title: "Invoicing · Stackivo Feature",
  description: "Professional invoices in seconds — GST-ready, multi-currency, recurring, and customizable. Built for Indian freelancers.",
  alternates: { canonical: "/features/invoicing" },
  openGraph: {
    title: "Invoicing · Stackivo Feature",
    description: "Professional invoices in seconds — GST-ready, multi-currency, recurring, and customizable. Built for Indian freelancers.",
    url: `${siteConfig.url}/features/invoicing`,
  },
};

const BENEFITS = [
  { icon: FileText, title: "One-click invoice creation", desc: "Clean visual editor. Line items, discounts, taxes auto-calculated. Duplicate, recurring, or from tracked time." },
  { icon: Calculator, title: "GST engine built-in", desc: "CGST/SGST/IGST auto-split by place of supply. GSTIN validation. HSN/SAC codes. Export invoices zero-rated under LUT." },
  { icon: Globe, title: "Multi-currency with locked FX", desc: "Invoice in USD, EUR, GBP, etc. FX rate locked at issue date. INR equivalent stored for accounting." },
  { icon: Repeat, title: "Recurring invoices", desc: "Choose how often to create an invoice and whether to review it before sending." },
  { icon: Zap, title: "Time → Invoice in one click", desc: "Unbilled hours → invoice with rates auto-applied. No copy-paste." },
  { icon: Download, title: "Professional PDF + public link", desc: "Branded PDF with your logo/colors. Public pay link with UPI, Razorpay, card, bank transfer." },
];

const WORKFLOWS = [
  {
    title: "Create → Send → Pay",
    steps: ["New invoice or from tracked time", "GST auto-calculated by client state", "Send via email + public pay link"],
  },
  {
    title: "Client pays",
    steps: ["Client opens link, chooses UPI/Card/NetBanking", "Razorpay handles payment", "Auto-marked paid, receipt generated"],
  },
  {
    title: "Recurring invoices",
    steps: ["Set frequency, start date, end conditions", "Auto-generates on schedule", "Auto-sends if 'sent' status selected"],
  },
];

const FAQS = [
  {
    q: "Does Stackivo calculate GST automatically?",
    a: "Yes. Enter client's state and GSTIN — Stackivo determines place of supply and applies CGST/SGST (intra-state) or IGST (inter-state) automatically. Export invoices are zero-rated under LUT.",
  },
  {
    q: "Can I invoice in foreign currency?",
    a: "Yes. Choose any supported currency. FX rate is locked at issue date from a reliable source. INR equivalent is stored for your accounting and Pulse analytics.",
  },
  {
    q: "How do recurring invoices work?",
    a: "Choose a schedule and start date. Select draft mode if you want to review each invoice before it goes out.",
  },
  {
    q: "Can I customize invoice branding?",
    a: "You can add your logo and brand colour, edit your invoice notes and choose a numbering prefix.",
  },
  {
    q: "What payment methods are supported?",
    a: "UPI, Razorpay (cards, netbanking, wallets), bank transfer, manual (cash/cheque/other). International: Stripe, PayPal, Wise via payment links.",
  },
];

export default function InvoicingFeaturePage() {
  return (
    <>
      <PageHero title={<>Invoicing</>} subtitle={<>Professional invoices in seconds: GST-ready, multi-currency, recurring, and customizable. Built for Indian freelancers.</>}>
        <div className="mt-2 flex flex-wrap gap-2.5">
          <Button asChild size="lg">
            <Link href={pageSignup("/features/invoicing")}>Get started</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/demo">Try a sample case</Link>
          </Button>
        </div>
      </PageHero>
      <Section size="default" id="benefits">
        <SectionHeading title="Why Stackivo invoicing" subtitle="GST done right. Multi-currency done right. Recurring done right." />
        <RuledColumns cols={3}>
          {BENEFITS.map((b) => (
            <RuledColumn key={b.title} title={b.title} index={b.icon}>
              <p className="text-muted-foreground">{b.desc}</p>
            </RuledColumn>
          ))}
        </RuledColumns>
      </Section>

      <Section size="default" id="workflows">
        <SectionHeading title="Real freelancer workflows" subtitle="From tracked time to paid invoice." />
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
          title="Ready to invoice like a pro?"
          text="Choose the tools you need during early access."
          href={pageSignup("/features/invoicing")}
          cta="Get started"
          track="feature_page"
        />
      </div>
    </>
  );
}