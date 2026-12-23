import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { demoSteps } from "@/features/deals/demo";
import { ComparisonWorksheet } from "./comparison-worksheet";
import { CurrentTool } from "./current-tool";
import {
  CrewBand,
  pill,
  RuledSection,
  SiteHeader,
  SitePage,
  siteHeading,
  siteLink,
} from "./site";

export const alternatives = {
  bonsai: { name: "Bonsai", url: "https://www.hellobonsai.com" },
  honeybook: { name: "HoneyBook", url: "https://www.honeybook.com" },
  clienter: { name: "Clienter", url: "https://clienter.in" },
  retainer: { name: "Retainer", url: "https://retainer.in" },
  zoho: { name: "Zoho Books", url: "https://www.zoho.com/books/" },
} as const;
type Alternative = keyof typeof alternatives;

export function comparisonMetadata(id?: Alternative): Metadata {
  const title = id ? "Collectant and " + alternatives[id].name : "Compare payment follow-ups";
  const description =
    "Try a ₹35,000 client project with a partial transfer, a missed promise and a final credit. Compare the steps it takes to close the balance.";
  const url = id ? "/compare/stackivo-vs-" + id : "/compare";
  const images = ["/products/collectant/share"];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

const questions = [
  {
    title: "Can I start with something I already sent?",
    text: "With Collectant, yes. Even a chat works.",
  },
  { title: "Who presses send?", text: "Here, always you." },
  { title: "Where does the money go?", text: "Straight to your bank." },
];

export function ComparisonPage({ id }: { id?: Alternative }) {
  const alternative = id ? alternatives[id] : null;
  const steps = demoSteps();
  const [start, partial, promise, missed, paid] = steps;
  const checks = [
    {
      title: "Start from an agency email",
      detail:
        "Two reels are live. Enter the payer, work, fee and source without issuing a new invoice.",
      open: start.open,
      received: start.received,
    },
    {
      title: "Record the first transfer",
      detail: "Confirm the ₹20,000 credit in your bank. Keep the unpaid part of the fee open.",
      open: partial.open,
      received: partial.received,
    },
    {
      title: "Log a promised date",
      detail:
        "The agency says Friday. Record the promise and check whether the amount received stays the same.",
      open: promise.open,
      received: promise.received,
    },
    {
      title: "Review a missed promise",
      detail:
        "Friday passes. Review the next message and the authorised recipient before contacting anyone.",
      open: missed.open,
      received: missed.received,
    },
    {
      title: "Confirm the final credit",
      detail:
        "Record the remaining ₹15,000 after checking your bank. Check that both transfers appear in the history.",
      open: paid.open,
      received: paid.received,
    },
  ];
  return (
    <SitePage>
      <div className="space-y-7">
        {alternative && (
          <Link className={siteLink} href="/compare">
            All comparisons
          </Link>
        )}
        <SiteHeader
          title={
            alternative ? "Compare Collectant and " + alternative.name : "You may not need to switch"
          }
          lead={
            alternative
              ? "A client owes you ₹35,000. They pay part of it, promise the rest and miss the date. Try the same case in both tools."
              : "Most people already use something. Pick yours and see if Stackivo adds anything."
          }
        >
          {alternative && (
            <a href={alternative.url} className={siteLink} target="_blank" rel="noopener noreferrer">
              Visit {alternative.name}
              <ArrowUpRight className="size-4" aria-hidden />
            </a>
          )}
        </SiteHeader>
        {!alternative && <CurrentTool />}
      </div>
      {!alternative && <RuledSection title="Questions to ask any tool" items={questions} />}
      <section className="space-y-6">
        {!alternative && (
          <div>
            <h2 className={siteHeading}>Put your tool to the test</h2>
            <p className="mt-2.5 max-w-[660px] text-muted-foreground">
              A client owes you ₹35,000. They pay part of it, promise the rest and miss the date. Check what
              your tool does at each step.
            </p>
            <nav aria-label="Compare another tool" className="mt-5 flex flex-wrap gap-2">
              {Object.entries(alternatives).map(([key, tool]) => (
                <Link key={key} className={pill} href={"/compare/stackivo-vs-" + key}>
                  {tool.name}
                </Link>
              ))}
            </nav>
          </div>
        )}
        <ComparisonWorksheet
          key={id ?? "other"}
          name={alternative?.name ?? "Your tool"}
          checks={checks}
        />
      </section>
      <CrewBand
        pose="ivo-think"
        title="Try it before you decide"
        text="A made-up client, a real conversation."
        href="/demo"
        cta="Try the sample case"
        track="compare_demo"
      />
    </SitePage>
  );
}
