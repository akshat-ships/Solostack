"use client";
import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpLeft,
  CheckCircle2,
  Clock3,
  FileText,
  MessageSquareText,
} from "lucide-react";
import { lookup } from "@/features/products/catalog";
import { ProductMark } from "@/features/products/mark";

type Example = {
  name: string;
  payer: string;
  amount: string;
  remaining: string;
  received: string;
  ratio: number;
  overdue: number;
  title: string;
  status: string;
  detail: string;
  message: string;
};
export function RecoveryWindow({ cases }: { cases: Example[] }) {
  const [selected, choose] = useState(0);
  const [expanded, show] = useState(false);
  const row = cases[selected];
  const draft = selected === 0;
  return (
    <div className="relative min-w-0">
      <article
        aria-label="Interactive Collectant example"
        className="relative overflow-hidden rounded-2xl border bg-card shadow-[0_24px_64px_-30px_hsl(var(--foreground)/0.30)]"
      >
        <div className="flex items-center justify-between gap-2 bg-foreground px-4 py-4 text-background sm:px-6">
          <div className="flex items-center gap-3">
            <ProductMark small product={lookup("collectant")!} />
            <span className="font-display text-lg font-semibold tracking-tight">Collectant</span>
          </div>
          <span className="flex items-center gap-2 text-xs font-medium text-background/80">
            <span className="size-1.5 rounded-full bg-background/70" />
            Sample case
          </span>
        </div>
        <div
          role="group"
          aria-label="Choose a case"
          className="grid grid-cols-3 border-b bg-background text-sm"
        >
          {cases.map((item, i) => (
            <button
              key={item.payer}
              aria-pressed={i === selected}
              onClick={() => {
                choose(i);
                show(false);
              }}
              className="min-h-14 border-b-2 border-transparent px-1 py-2 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:text-info-strong sm:text-sm"
            >
              {item.status}
            </button>
          ))}
        </div>
        <div className="space-y-5 p-4 sm:p-6" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <span className="hidden size-11 shrink-0 place-items-center rounded-lg bg-info-subtle font-display font-semibold text-info-strong sm:grid">
                {row.payer
                  .split(" ")
                  .map((s) => s[0])
                  .join("")}
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold tracking-tight">{row.payer}</h2>
                <p className="text-sm text-muted-foreground">{row.name}</p>
              </div>
            </div>
            <span className="flex items-center gap-1.5 rounded-full bg-warning-subtle px-3 py-1 text-xs font-medium text-warning-strong">
              <Clock3 className="size-3.5" />
              {row.overdue} days overdue
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 border-y py-5">
            <div>
              <p className="text-sm text-muted-foreground">Outstanding</p>
              <p className="my-1 font-mono text-3xl font-medium tracking-tight sm:text-4xl">
                {row.remaining}
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="size-4" />
                  Fee {row.amount}
                </span>
                <span className="inline-flex items-center gap-1.5 text-success-strong">
                  <ArrowDownLeft className="size-4" />
                  Received {row.received}
                </span>
              </div>
            </div>
            <div className="relative grid size-20 shrink-0 place-items-center sm:size-24">
              <svg
                viewBox="0 0 100 100"
                aria-hidden
                className="absolute inset-0 size-full -rotate-90"
                stroke="currentColor"
                strokeWidth="9"
                fill="none"
              >
                <circle className="text-primary" cx="50" cy="50" r="44" />
                {row.ratio > 0 && (
                  <circle
                    className="text-success"
                    pathLength="100"
                    cx="50"
                    cy="50"
                    r="44"
                    strokeDasharray={row.ratio * 100 + " 100"}
                  />
                )}
              </svg>
              <div className="text-center">
                <span className="block font-mono text-lg font-medium">
                  {Math.round(row.ratio * 100)}%
                </span>
                <span className="block text-xs text-muted-foreground">Paid</span>
              </div>
            </div>
          </div>
          <div className="rounded-lg bg-info-subtle p-4">
            <div className="flex gap-2 text-sm font-semibold text-info-strong">
              <MessageSquareText className="mt-0.5 size-4 shrink-0" />
              {expanded ? (draft ? "Sample follow-up" : "Private checklist") : row.title}
            </div>
            <p className="mt-2 min-h-10 text-sm leading-relaxed">
              {expanded ? row.message : row.detail}
            </p>
            <button
              className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-info-strong hover:underline"
              aria-expanded={expanded}
              onClick={() => show(!expanded)}
            >
              {expanded ? "Back to next step" : draft ? "Preview follow-up" : "See what to check"}
              {expanded ? <ArrowUpLeft className="size-4" /> : <ArrowRight className="size-4" />}
            </button>
          </div>
        </div>
      </article>
      <div className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <CheckCircle2 className="size-4 text-success-strong" />
        You decide what to send and when.
      </div>
    </div>
  );
}
