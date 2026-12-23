"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { bundles, lookup } from "@/features/products/catalog";
import { productEntry, setHref } from "@/features/products/destination";
import { ProductMark } from "@/features/products/mark";
import { Button } from "@/components/ui/button";

const jobs = [
  "Follow up on overdue fees and invoices.",
  "Check fees and rights before agreeing to a campaign.",
  "Manage projects, record hours and bill for the work.",
];
export function ProductPicker({ signedIn }: { signedIn: boolean }) {
  const [index, select] = useState(0);
  const selection = bundles[index];
  return (
    <div className="grid items-start gap-8 lg:grid-cols-12 lg:gap-16">
      <div className="lg:col-span-5">
        <p className="font-mono text-xs font-medium uppercase tracking-widest text-info-strong">
          Your Stackivo bundle
        </p>
        <h2 className="mt-4 font-display text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
          Choose the tools that fit your work.
        </h2>
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
          Start with one product. Each has its own workspace, and you can switch between them with the
          same account.
        </p>
        <div role="group" aria-label="Suggested bundles" className="mt-8 space-y-2">
          {bundles.map((b, i) => (
            <button
              key={b.name}
              onClick={() => select(i)}
              aria-pressed={i === index}
              className="flex min-h-14 w-full items-center justify-between gap-4 rounded-lg border border-transparent px-4 py-3 text-left hover:bg-muted aria-pressed:border-primary/25 aria-pressed:bg-info-subtle aria-pressed:text-info-strong"
            >
              <span>
                <span className="block font-semibold">{b.name}</span>
                <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
                  {jobs[i]}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0" />
            </button>
          ))}
        </div>
      </div>
      <div
        aria-live="polite"
        className="min-w-0 overflow-hidden rounded-2xl border bg-card lg:col-span-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4 sm:px-7">
          <h3 className="font-display text-xl font-semibold tracking-tight">{selection.name}</h3>
          <span className="text-sm text-muted-foreground">{selection.ids.length} products</span>
        </div>
        <div className="divide-y px-5 sm:px-7">
          {selection.ids.map((id) => {
            const p = lookup(id)!;
            return (
              <Link
                key={id}
                href={"/products/" + id}
                className="group flex min-h-16 items-center gap-4 py-5"
              >
                <ProductMark product={p} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold group-hover:text-primary">{p.name}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
                    {p.description}
                  </span>
                </span>
                <ArrowRight className="size-4 text-muted-foreground group-hover:text-primary" />
              </Link>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-3 border-t bg-background p-5 sm:px-7">
          <Button asChild size="lg">
            <Link href={productEntry(setHref(selection), signedIn)}>
              Customize this bundle <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="ghost">
            <Link href="/products">All products</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
