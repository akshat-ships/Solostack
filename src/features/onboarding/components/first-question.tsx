"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CrewFace, type CrewPose } from "@/features/crew/crew";
import { LiveCrew } from "@/features/crew/live-crew";
import { keepPaste, type PasteKind } from "@/features/deals/paste-handoff";
import { lookup, products, type Slug } from "@/features/products/catalog";
import { ProductMark } from "@/features/products/mark";
import { businessSetupTarget, setHref } from "@/features/products/destination";
import { SetupHeader } from "./setup-frame";

type Agent = "collectant" | "negotiator" | "reviewer";
type Job = Agent | "ivo";

const jobs: [Job, string, string][] = [
  ["collectant", "A client hasn’t paid me", "Collectant works out why and gets it moving"],
  ["negotiator", "I got an offer", "Negotiator helps you see what it’s worth"],
  ["reviewer", "I have terms to check", "Reviewer shows you what changed"],
  ["ivo", "I want everything in one place", "I’ll help you pick the products you need"],
];
const agents: Record<
  Agent,
  { title: string; label: string; hint: string; say: string; pose: CrewPose; kind: PasteKind }
> = {
  collectant: {
    title: "Show me what’s unpaid",
    label: "Paste a chat, an email or an invoice",
    hint: "Aster House: Yes, it is with approvals. Will update you.",
    say: "Hello. I get unpaid work moving again. The messy version is fine.",
    pose: "collectant-ask",
    kind: "unpaid",
  },
  negotiator: {
    title: "What did they offer?",
    label: "Paste their message or brief",
    hint: "We can do ₹40,000 for 2 reels. 6 months usage, payment 45 days after posting.",
    say: "Hey! Never say yes to a number on the first call.",
    pose: "negotiator-work",
    kind: "offer",
  },
  reviewer: {
    title: "Start with the first terms",
    label: "Paste what you agreed, or their first offer",
    hint: "Fee ₹64,000 for 8 episodes, 2 edits each. Usage 3 months.",
    say: "Hello. Give me the first version, then the new one, and I’ll show you what moved.",
    pose: "reviewer-work",
    kind: "offer",
  },
};
const link = "font-semibold text-info-strong underline underline-offset-4";
const choice =
  "flex w-full items-center gap-4 rounded-2xl border p-3.5 text-left transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-info-subtle";

/** The first thing a new account sees. Nothing here is saved or sent. */
export function FirstQuestion() {
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(null);
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<Slug[]>([]);
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) title.current?.focus();
    moved.current = true;
  }, [job]);

  const agent = job && job !== "ivo" ? agents[job] : null;
  const pose: CrewPose = agent ? agent.pose : job ? "ivo-point" : "ivo-wave";
  const name = agent ? lookup(job as Agent)!.name : "Ivo";
  const say = agent
    ? agent.say
    : job
      ? "Start small. You can grow this into your whole business."
      : "Hi, I’m Ivo. Tell me what’s bothering you and I’ll bring the right one of us.";
  const heading =
    "text-balance font-display text-3xl font-extrabold tracking-tight outline-none sm:text-4xl";
  const pick = (next: Job | null) => {
    setJob(next);
    setText("");
  };

  return (
    <div className="grid min-h-dvh gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-10">
      <aside className="order-last flex items-center gap-4 rounded-band border bg-background p-5 lg:order-none lg:flex-col lg:justify-center lg:gap-6 lg:p-10">
        <div
          aria-live="polite"
          className="order-last min-w-0 max-w-[380px] rounded-tile bg-card px-5 py-4 lg:order-none"
        >
          <p className="text-sm font-semibold text-info-strong">{name}</p>
          <p className="mt-0.5 text-pretty font-medium lg:text-lg">{say}</p>
        </div>
        <LiveCrew
          pose={pose}
          className="size-24 lg:h-auto lg:w-full lg:max-w-[260px]"
        />
      </aside>
      <div className="flex min-w-0 flex-col lg:pr-8">
        <SetupHeader step={job ? 2 : 1} of={2} leave={{ href: "/dashboard/products", label: "Skip" }} />
        <main className="flex w-full max-w-[640px] flex-1 flex-col justify-center gap-6 py-8">
          {!job && (
            <>
              <h1 ref={title} tabIndex={-1} className={heading}>
                What would help most today?
              </h1>
              <ul className="space-y-2.5">
                {jobs.map(([who, question, answer]) => (
                  <li key={who}>
                    <button type="button" className={choice} onClick={() => pick(who)}>
                      <CrewFace who={who} className="size-14" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg font-semibold">{question}</span>
                        <span className="block text-muted-foreground">{answer}</span>
                      </span>
                      <ArrowRight className="size-5 shrink-0" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="leading-8 text-muted-foreground">
                Something else?{" "}
                <Link className={link} href={businessSetupTarget("/dashboard/invoices/new")}>
                  Send an invoice
                </Link>
                ,{" "}
                <Link className={link} href="/dashboard/contracts">
                  write an agreement
                </Link>
                ,{" "}
                <Link className={link} href="/dashboard/clients">
                  set up your clients
                </Link>{" "}
                or{" "}
                <Link className={link} href="/dashboard/projects">
                  plan a job
                </Link>
                . You can also{" "}
                <Link className={link} href="/onboarding/business">
                  add your business details
                </Link>{" "}
                now.
              </p>
            </>
          )}
          {agent && (
            <form
              className="space-y-6"
              onSubmit={(e) => {
                e.preventDefault();
                keepPaste(text, agent.kind);
                router.push(lookup(job as Agent)!.href + "#add");
              }}
            >
              <h1 ref={title} tabIndex={-1} className={heading}>
                {agent.title}
              </h1>
              <div className="space-y-2">
                <label htmlFor="first-paste" className="font-semibold">
                  {agent.label}
                </label>
                <textarea
                  id="first-paste"
                  rows={6}
                  maxLength={4000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={agent.hint}
                  aria-describedby="first-paste-note"
                  className="block w-full rounded-lg border border-input bg-card px-4 py-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <p id="first-paste-note" className="text-sm text-muted-foreground">
                  I’ll pick out what I can on the next screen, and you check it. Nothing is sent to
                  anyone.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Button type="submit" size="lg">
                  {text.trim() ? "Carry on" : "Type it myself"} <ArrowRight />
                </Button>
                <Button type="button" size="lg" variant="ghost" onClick={() => pick(null)}>
                  Back
                </Button>
              </div>
            </form>
          )}
          {job === "ivo" && (
            <>
              <div>
                <h1 ref={title} tabIndex={-1} className={heading}>
                  What do you want to use?
                </h1>
                <p className="mt-3 text-lg text-muted-foreground">
                  Pick as many as you like. You can add or remove any of them later.
                </p>
              </div>
              <ul className="space-y-2.5">
                {products.map((p) => (
                  <li key={p.slug}>
                    <button
                      type="button"
                      className={choice}
                      aria-pressed={chosen.includes(p.slug)}
                      onClick={() =>
                        setChosen((ids) =>
                          ids.includes(p.slug) ? ids.filter((id) => id !== p.slug) : [...ids, p.slug],
                        )
                      }
                    >
                      <ProductMark product={p} small />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{p.name}</span>
                        <span className="block text-sm text-muted-foreground">{p.description}</span>
                      </span>
                      {chosen.includes(p.slug) && (
                        <Check aria-hidden className="size-5 shrink-0 text-info-strong" />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2.5">
                <Button asChild size="lg">
                  <Link href={chosen.length ? setHref(chosen) : "/dashboard/products"}>
                    See my products <ArrowRight />
                  </Link>
                </Button>
                <Button type="button" size="lg" variant="ghost" onClick={() => pick(null)}>
                  Back
                </Button>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
