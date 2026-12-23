import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { demoSteps } from "@/features/deals/demo";
import { lookup } from "@/features/products/catalog";
import { ProductMark } from "@/features/products/mark";
import { ComparisonWorksheet } from "./comparison-worksheet";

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

const link =
  "inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring";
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
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-10 sm:py-16">
      <div className="flex items-center gap-3 text-sm font-semibold">
        <ProductMark product={lookup("collectant")!} small /> Collectant
        {alternative && (
          <Link className={link + " ml-auto"} href="/compare">
            All comparisons
          </Link>
        )}
      </div>
      <h1 className="mt-6 max-w-4xl text-balance font-display text-3xl font-semibold tracking-tight sm:text-5xl">
        {alternative
          ? "Compare Collectant and " + alternative.name
          : "How does your tool handle a late payment?"}
      </h1>
      <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
        A client owes you ₹35,000. They pay part of it, promise the rest and miss the date. Try the same
        case in both tools and see where you still need a spreadsheet or a reminder.
      </p>
      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
        <Link
          href="/demo"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Try the example <ArrowRight className="size-4" aria-hidden />
        </Link>
        {alternative && (
          <a href={alternative.url} className={link} target="_blank" rel="noopener noreferrer">
            Visit {alternative.name}
            <ArrowUpRight className="size-4" aria-hidden />
          </a>
        )}
      </div>
      {!alternative && (
        <nav aria-label="Compare another tool" className="mt-10 flex flex-wrap gap-2">
          {Object.entries(alternatives).map(([key, tool]) => (
            <Link
              key={key}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border bg-card px-4 text-sm font-medium hover:bg-accent"
              href={"/compare/stackivo-vs-" + key}
            >
              {tool.name}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          ))}
        </nav>
      )}
      <ComparisonWorksheet
        key={id ?? "other"}
        name={alternative?.name ?? "Your tool"}
        checks={checks}
      />
      <section className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t pt-8">
        <div className="max-w-xl space-y-2">
          <h2 className="font-display text-xl font-semibold">Keep the tools you already use</h2>
          <p className="text-muted-foreground">
            Track an external balance in Collectant. Use Collections for invoices you issued in Stackivo
            so the same payment appears only once.
          </p>
        </div>
        <Link className={link} href="/products/collectant">
          Explore Collectant <ArrowRight className="size-4" aria-hidden />
        </Link>
      </section>
    </div>
  );
}
