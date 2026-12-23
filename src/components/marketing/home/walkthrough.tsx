"use client";
import { useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { demoSteps } from "@/features/deals/demo";
import { ProductMark } from "@/features/products/mark";
import { lookup } from "@/features/products/catalog";

export function Walkthrough({ steps }: { steps: ReturnType<typeof demoSteps> }) {
  const [index, setIndex] = useState(0);
  const row = steps[index];
  const last = index === steps.length - 1;
  return (
    <section
      aria-label="Collectant walkthrough"
      className="overflow-hidden rounded-2xl border bg-card shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 bg-foreground p-5 text-background sm:px-7">
        <span className="flex items-center gap-3 font-display text-lg font-semibold">
          <ProductMark small product={lookup("collectant")!} />
          Collectant
        </span>
        <span className="text-sm text-background/80">
          Step {index + 1} of {steps.length}
        </span>
      </div>
      <div className="p-4 sm:p-7">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold">{row.payer}</h2>
            <p className="text-sm text-muted-foreground">{row.project}</p>
          </div>
          <span className="text-sm text-muted-foreground">{row.day}</span>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <div className="grid grid-cols-2 gap-2 border-t pt-5">
            <p className="text-sm text-muted-foreground">
              Outstanding
              <span className="mt-1 block font-mono text-xl font-medium text-foreground sm:text-3xl">
                {row.open}
              </span>
            </p>
            <p className="text-right text-sm text-muted-foreground">
              Received
              <span className="mt-1 block font-mono text-xl font-medium text-success-strong sm:text-3xl">
                {row.received}
              </span>
            </p>
          </div>
          <div className="my-5 h-2 overflow-hidden rounded-full bg-primary" aria-hidden>
            <div className="ml-auto h-full bg-success" style={{ width: row.percent }} />
          </div>
          <div className="min-h-40 rounded-lg bg-info-subtle p-4 sm:p-5">
            <h3 className="text-lg font-semibold text-info-strong">{row.title}</h3>
            <p className="mt-2 leading-relaxed">{row.note}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap-reverse items-center justify-between gap-2">
          <Button variant="ghost" size="lg" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            <ArrowLeft />
            Back
          </Button>
          <Button
            size="lg"
            className="h-auto min-h-11 whitespace-normal px-3 py-2"
            onClick={() => setIndex(last ? 0 : index + 1)}
          >
            {row.action}
            {last ? <RotateCcw /> : <ArrowRight />}
          </Button>
        </div>
      </div>
    </section>
  );
}
