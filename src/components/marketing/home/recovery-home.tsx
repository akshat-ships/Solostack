import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  FileText,
  Landmark,
  MessageSquareText,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { productEntry } from "@/features/products/destination";
import { ProductPicker } from "./product-picker";

export const recoveryQuestions = [
  {
    q: "Can I start without a formal contract?",
    a: "Yes. Record the client or agency, amount and work delivered. Reference the chat, email or invoice where the amount was agreed. If the due date is unclear, leave it blank and confirm it before following up.",
  },
  {
    q: "What if the agency refuses to pay?",
    a: "Record the refusal and any amount the agency acknowledges. Keep the balance open, review what was delivered and decide how to respond. A promise or a transfer screenshot never counts as money received.",
  },
  {
    q: "Does Stackivo contact my client?",
    a: "Collectant prepares a next step for you to review. You choose whether to use a draft and send it through your usual channel. You can pause follow-ups or record a request to stop contact.",
  },
  {
    q: "Where does the money go?",
    a: "Your client pays you directly. Check your bank and record the amount you received. Stackivo does not take custody of the money.",
  },
  {
    q: "Can I use Collectant with my existing invoicing tool?",
    a: "Yes. Track externally billed work individually or import multiple balances. For invoices issued in Stackivo, open Collections so the same amount is counted only once.",
  },
  {
    q: "Do I need to buy a whole bundle?",
    a: "No. During early access you can choose individual workspaces and change your shortcuts. Removing a shortcut keeps your work intact.",
  },
];
const wrap = "mx-auto max-w-7xl px-5 sm:px-8";
const label = "font-mono text-xs font-medium uppercase tracking-widest text-info-strong";
const heading = "font-display text-3xl font-semibold tracking-[-0.045em] sm:text-4xl";
const steps = [
  {
    icon: FileText,
    title: "Start with what you have",
    copy: "Enter the fee, the work and who owes you. A WhatsApp message or an agency email can be your starting point.",
  },
  {
    icon: MessageSquareText,
    title: "Find the hold-up",
    copy: "Is approval pending, a date missed or part of the fee disputed? Review the suggested next step before you contact anyone.",
  },
  {
    icon: Landmark,
    title: "Confirm what arrived",
    copy: "Check your bank, record each credit and follow up on the remaining amount. Keep a history of every commitment.",
  },
];
export function RecoveryHome({ signedIn }: { signedIn: boolean }) {
  return (
    <>
      <section className="scroll-mt-20 border-b bg-card py-16 sm:py-20" id="workflow">
        <div className={wrap}>
          <p className={label}>How Collectant works</p>
          <h2 className={heading + " mt-4"}>From unpaid work to a confirmed credit.</h2>
          <ol className="relative mt-10 grid gap-8 sm:grid-cols-3 sm:gap-10">
            {steps.map(({ icon: Icon, title, copy }, i) => (
              <li key={title} className="relative">
                {i < 2 && (
                  <span
                    aria-hidden
                    className="absolute left-24 top-6 hidden w-[calc(100%-3.5rem)] border-t border-dashed border-primary/40 sm:block"
                  />
                )}
                <div className="flex items-center gap-3">
                  <span className="grid size-12 place-items-center rounded-lg border border-primary/25 bg-info-subtle text-info-strong">
                    <Icon className="size-5" />
                  </span>
                  <span className="bg-card px-2 font-mono text-sm text-muted-foreground">0{i + 1}</span>
                </div>
                <h3 className="mt-5 font-display text-xl font-semibold tracking-tight">{title}</h3>
                <p className="mt-3 leading-relaxed text-muted-foreground">{copy}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section id="ai" className="scroll-mt-20 bg-foreground py-16 text-background sm:py-20">
        <div className={wrap + " grid items-center gap-10 lg:grid-cols-12"}>
          <div className="max-w-lg lg:col-span-6">
            <p className="flex items-center gap-2 text-sm font-medium text-background/80">
              <ShieldCheck className="size-5" />
              Your approval comes first
            </p>
            <h2 className={heading + " mt-5"}>“We’ll pay on Friday” is a date to check.</h2>
            <p className="mt-5 text-lg leading-relaxed text-background/80">
              Keep the promised date separate from money received. Collectant brings the case back for
              review if Friday passes without a credit.
            </p>
            <p className="mt-4 leading-relaxed text-background/75">
              Where AI reply review is enabled, choose the excerpt you want reviewed. You confirm the
              interpretation before updating the case.
            </p>
            <Link
              className="mt-5 inline-flex min-h-11 items-center gap-2 font-semibold hover:underline"
              href="/products/collectant"
            >
              Explore Collectant <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="rounded-2xl bg-card p-5 text-foreground sm:p-8 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-5">
              <div>
                <p className="text-sm text-muted-foreground">Example · Campaign stills</p>
                <h3 className="font-display text-xl font-semibold">Saffron Agency</h3>
              </div>
              <span className="font-mono text-2xl font-medium">₹12,000</span>
            </div>
            <ol className="mt-6 space-y-6">
              {[
                ["Thursday", "Payment promised", "The agency confirms a Friday payment."],
                ["Friday", "Check your bank", "Only record the amount that arrived."],
                [
                  "Saturday",
                  "Still unpaid?",
                  "Review the missed promise and ask for a transfer reference.",
                ],
              ].map(([day, title, copy], i) => (
                <li className="relative flex flex-col gap-1 pl-6 sm:flex-row sm:gap-4" key={day}>
                  {i < 2 && (
                    <span className="absolute -bottom-8 left-1 top-2 border-l border-primary/40" />
                  )}
                  <span
                    className={
                      "absolute left-0 top-2 size-2 rounded-full " +
                      (i === 2 ? "bg-warning" : "bg-primary")
                    }
                  />
                  <span className="w-24 shrink-0 text-sm leading-6 text-muted-foreground">{day}</span>
                  <div>
                    <p className="font-semibold">{title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{copy}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
      <section className={wrap + " scroll-mt-20 py-16 sm:py-24"} id="features">
        <ProductPicker signedIn={signedIn} />
      </section>
      <section className="scroll-mt-20 border-y bg-card" id="gst">
        <div className={wrap + " grid gap-8 py-14 lg:grid-cols-2 lg:gap-16"}>
          <div>
            <p className={label}>Already billing clients?</p>
            <h2 className={heading + " mt-4"}>Keep each balance in one place.</h2>
          </div>
          <div className="divide-y">
            {[
              [
                "collectant",
                "My invoices are elsewhere",
                "Bring in unpaid balances from your current tools.",
              ],
              ["collections", "I invoice in Stackivo", "Review outstanding invoices in Collections."],
              [
                "invoices",
                "I need to issue an invoice",
                "Prepare a new invoice with GST details where applicable.",
              ],
            ].map(([slug, title, copy]) => (
              <Link
                key={slug}
                href={"/products/" + slug}
                className="group flex items-center justify-between gap-4 py-4"
              >
                <div>
                  <h3 className="font-semibold group-hover:text-info-strong">{title}</h3>
                  <p className="text-sm text-muted-foreground">{copy}</p>
                </div>
                <ArrowUpRight className="size-5 shrink-0 text-primary" />
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section id="faq" className={wrap + " grid scroll-mt-20 gap-8 py-16 sm:py-24 lg:grid-cols-12"}>
        <div className="lg:col-span-5">
          <p className={label}>Common questions</p>
          <h2 className={heading + " mt-4"}>Before you start</h2>
        </div>
        <div className="divide-y border-y lg:col-span-7">
          {recoveryQuestions.map(({ q, a }) => (
            <details key={q} className="group">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="max-w-prose pb-6 leading-relaxed text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="border-t bg-info-subtle">
        <div className={wrap + " flex flex-wrap items-center justify-between gap-6 py-16 sm:py-20"}>
          <div>
            <h2 className={heading}>Start with one unpaid project.</h2>
            <p className="mt-3 text-lg text-muted-foreground">
              Your client pays you directly. You stay in charge of every follow-up.
            </p>
          </div>
          <Button asChild size="lg" className="h-12 px-6 text-base">
            <Link href={productEntry("/dashboard/collectant", signedIn)} data-cta="final_collectant">
              {signedIn ? "Open Collectant" : "Start with Collectant"}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
