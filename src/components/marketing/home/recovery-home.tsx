import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tilt } from "@/components/shared/tilt";
import { LiveCrew } from "@/features/crew/live-crew";
import { productEntry } from "@/features/products/destination";
import { categoryInk, ProductGlyph } from "@/features/products/mark";
import { agents, inPart, parts, type Agent } from "@/features/products/site-copy";
import { lookup, products } from "@/features/products/catalog";
import { RuledSection, siteHeading } from "../site";
import { PaymentSteps } from "./payment-steps";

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
    a: "Yes. Track externally billed work individually or import multiple balances. For invoices issued in Stackivo, open Invoices you sent in Collectant so the same amount is counted only once.",
  },
  {
    q: "Do I need to buy a whole bundle?",
    a: "No. During early access you can choose individual workspaces and change your shortcuts. Removing a shortcut keeps your work intact.",
  },
];
const never = [
  {
    title: "Message your client without you",
    text: "Every word waits for your yes, and you press send.",
  },
  {
    title: "Hold your money",
    text: "Clients pay your bank directly. It never passes through us.",
  },
  {
    title: "Promise a result",
    text: "Some clients won’t pay. You’ll know early, with everything written down.",
  },
];

export function RecoveryHome({ signedIn }: { signedIn: boolean }) {
  return (
    <>
      <section id="features" className="order-1 scroll-mt-24 space-y-6 max-sm:order-2">
        <div>
          <h2 className={siteHeading}>Start with the problem you have today</h2>
          <p className="mt-2.5 max-w-[620px] text-muted-foreground">
            {products.length} small products in four parts. Take one and use it alone. Add the next when the work
            asks for it.
          </p>
        </div>
        <div className="scroll-tip grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {parts.map((part) => (
            <Tilt key={part.slug}>
              <Link
                href={"/products/" + part.slug}
                data-cta={"home_part_" + part.slug}
                className="flex h-full flex-col gap-1.5 rounded-tile border bg-card p-5 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={"text-sm font-semibold " + categoryInk[part.name]}>{part.name}</span>
                <h3 className="font-sans text-lg font-semibold leading-snug tracking-normal">
                  {part.title}
                </h3>
                <span className="text-sm text-muted-foreground">{part.when}</span>
                <ul className="mt-auto space-y-2 pt-4 text-sm">
                  {inPart(part.name).map((p) => (
                    <li key={p.slug} className="flex items-center gap-2.5">
                      <ProductGlyph product={p} />
                      {p.name}
                    </li>
                  ))}
                </ul>
              </Link>
            </Tilt>
          ))}
        </div>
      </section>
      <div className="order-2 max-sm:order-1">
        <PaymentSteps />
      </div>
      <section id="ai" className="order-3 scroll-mt-24 space-y-6">
        <h2 className={siteHeading}>Three agents. You stay in charge.</h2>
        <div className="scroll-tip grid gap-4 lg:grid-cols-3">
          {(Object.keys(agents) as Agent[]).map((slug) => (
            <Tilt key={slug}>
              <Link
                href={"/products/" + slug}
                data-cta={"home_agent_" + slug}
                className="flex h-full items-center gap-4 rounded-tile bg-muted p-5 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LiveCrew pose={`${slug}-work`} className="tilt-front h-[100px] w-[92px]" />
                <span>
                  <strong className="text-lg font-semibold">{lookup(slug)!.name}</strong>
                  <span className="block text-sm text-muted-foreground">{agents[slug].line}</span>
                </span>
              </Link>
            </Tilt>
          ))}
        </div>
      </section>
      <div className="order-4 border-t pt-10">
        <RuledSection title="Three things we’ll never do" items={never} />
      </div>
      <section id="faq" className="order-5 grid scroll-mt-24 gap-6 lg:grid-cols-[1fr_2fr] lg:gap-12">
        <h2 className={siteHeading}>Before you start</h2>
        <div className="divide-y border-y">
          {recoveryQuestions.map(({ q, a }) => (
            <details key={q} className="group">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="max-w-prose pb-6 text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="order-6 flex flex-wrap items-center gap-7 rounded-band bg-crew-ivo-tint p-6 sm:p-11">
        <div className="flex-[1_1_320px]">
          <h2 className={siteHeading}>Who owes you right now?</h2>
          <p className="mb-5 mt-2.5 text-muted-foreground">
            Start with one client. Stackivo is in early access, so you’ll be among the first.
          </p>
          <Button asChild size="lg">
            <Link href={productEntry("/dashboard/collectant", signedIn)} data-cta="final_collectant">
              {signedIn ? "Open Collectant" : "Start with one client"}
            </Link>
          </Button>
        </div>
        <LiveCrew
          pose="crew"
          alt="Negotiator, Ivo, Collectant and Reviewer"
          className="h-auto w-full max-w-[440px] flex-[1_1_300px] shrink"
        />
      </section>
    </>
  );
}
