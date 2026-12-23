"use client";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Crew, CrewFace } from "../crew/crew";
import { compare, money, type Deal } from "./model";
import { reviewChecks } from "./terms";

type Tone = "wait" | "good" | "plain";
type Row = { d: Deal; cells: [string, string]; status: string; tone: Tone; done: boolean };
const tones: Record<Tone, string> = {
  wait: "bg-warning-subtle text-warning-strong",
  good: "bg-success-subtle text-success-strong",
  plain: "bg-muted text-muted-foreground",
};
const plural = (n: number, one: string, many: string) => n + " " + (n === 1 ? one : many);

/** A balance added part-way through never had an offer to check. */
export const isOffer = (d: Deal) => {
  const first = d.entries[0].change;
  return first.type === "start" && !first.opening;
};
const settled = (d: Deal) => d.confirmed && !d.draft;

export function negotiatorRow(d: Deal): Row {
  const first = d.entries[0].change;
  const offered = first.type === "start" ? first.offer.fee : d.offer.fee;
  const done = settled(d);
  return {
    d,
    cells: [
      money(offered),
      done ? money(d.offer.fee) : d.draft ? money(d.draft.offer.fee) + " in the new version" : "Not yet",
    ],
    status: !done ? "Needs an answer" : d.offer.fee === offered ? "Agreed as offered" : "Agreed",
    tone: done ? "good" : "wait",
    done,
  };
}

export function reviewerRow(d: Deal): Row {
  const done = settled(d);
  const version = d.draft?.offer ?? d.offer;
  const changed = d.draft ? compare(d.offer, d.draft.offer).length : 0;
  const checks = done ? 0 : reviewChecks(version).length;
  const found = [
    d.draft && (changed ? plural(changed, "term", "terms") + " changed" : "Nothing changed"),
    checks > 0 && plural(checks, "thing", "things") + " to ask",
  ].filter(Boolean);
  return {
    d,
    cells: [
      d.draft?.source ?? d.source,
      found.join(", ") || (done ? "Terms confirmed" : "Nothing to ask"),
    ],
    status: done ? "Agreed" : changed || checks ? "Needs an answer" : "Ready to confirm",
    tone: done ? "good" : changed || checks ? "wait" : "plain",
    done,
  };
}

const copy = {
  negotiator: {
    columns: ["Client", "They offered", "Ended at"],
    empty: "Bring me the first offer",
    hint: "Add the fee and what they want for it. I’ll show you what it’s really worth.",
    add: "Check an offer",
    note: "Your costs and lowest fee stay private. I don’t save them, and clients never see them.",
    other: { who: "reviewer", name: "Reviewer", line: "Check the terms before you agree to the money" },
  },
  reviewer: {
    columns: ["Client", "What I read", "What I found"],
    empty: "Nothing to read yet",
    hint: "Add the terms from an email, a chat or a contract. I’ll show you what to ask before you agree.",
    add: "Check new terms",
    note: "I compare terms and flag what to ask. For anything large or unusual, ask a lawyer as well.",
    other: { who: "negotiator", name: "Negotiator", line: "Put a price on a term they changed" },
  },
} as const;

export function OfferList({
  mode,
  records,
  open,
  add,
  otherHref,
}: {
  mode: "negotiator" | "reviewer";
  records: Deal[];
  open: (id: string) => void;
  add: () => void;
  otherHref?: string;
}) {
  const [filter, setFilter] = useState("All");
  const text = copy[mode];
  const all = records
    .filter(isOffer)
    .map(mode === "negotiator" ? negotiatorRow : reviewerRow)
    .sort((a, b) => Number(a.done) - Number(b.done));
  const filters = ["All", "Needs an answer", mode === "negotiator" ? "Agreed" : "Done"];
  const rows = all.filter((r) => filter === "All" || r.done === (filter !== "Needs an answer"));
  if (!all.length)
    return (
      <section
        className={cn(
          "flex flex-col items-center gap-3 rounded-2xl border px-6 py-12 text-center",
          mode === "negotiator" ? "bg-crew-negotiator-panel" : "bg-crew-reviewer-panel",
        )}
      >
        <Crew pose={mode === "negotiator" ? "negotiator-work" : "reviewer-work"} className="h-36 w-48" />
        <h2 className="font-display text-2xl font-bold tracking-tight">{text.empty}</h2>
        <p className="max-w-md text-muted-foreground">{text.hint}</p>
        <Button size="lg" onClick={add}>
          {text.add} <ArrowRight />
        </Button>
      </section>
    );
  const other = (
    <>
      <CrewFace who={text.other.who} />
      <span className="flex-1">
        <span className="block font-semibold">{text.other.name}</span>
        <span className="block text-sm text-muted-foreground">{text.other.line}</span>
      </span>
      <ArrowRight className="size-4 shrink-0" />
    </>
  );
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <Button
            key={f}
            variant="outline"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className="aria-[pressed=true]:border-foreground aria-[pressed=true]:bg-foreground aria-[pressed=true]:text-background"
          >
            {f}
          </Button>
        ))}
      </div>
      <section aria-label={text.columns[0] + "s"} className="overflow-hidden rounded-2xl border bg-card">
        <div
          aria-hidden
          className="hidden grid-cols-[1.4fr_1fr_1.2fr_10rem] gap-4 border-b px-5 py-3 text-sm text-muted-foreground md:grid"
        >
          {text.columns.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        <div className="divide-y">
          {rows.map(({ d, cells, status, tone }) => (
            <button
              key={d.id}
              type="button"
              onClick={() => open(d.id)}
              className="grid w-full gap-x-4 gap-y-2 px-5 py-4 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:grid-cols-[1.4fr_1fr_1.2fr_10rem] md:items-center"
            >
              <span className="min-w-0">
                <span className="block font-semibold">{d.payer}</span>
                <span className="block text-sm text-muted-foreground">{d.name}</span>
              </span>
              {cells.map((cell, i) => (
                <span
                  key={i}
                  className={cn("text-sm", mode === "negotiator" && "font-semibold tabular-nums")}
                >
                  <span className="mr-2 font-normal text-muted-foreground md:sr-only">
                    {text.columns[i + 1]}
                  </span>
                  {cell}
                </span>
              ))}
              <span>
                <span
                  className={cn(
                    "inline-block rounded-full px-2.5 py-1 text-xs font-semibold",
                    tones[tone],
                  )}
                >
                  {status}
                </span>
              </span>
            </button>
          ))}
          {!rows.length && <p className="p-5 text-muted-foreground">Nothing here right now.</p>}
        </div>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <div
          className={cn(
            "flex items-center gap-4 rounded-2xl border p-4",
            mode === "negotiator" ? "bg-crew-negotiator-panel" : "bg-crew-reviewer-panel",
          )}
        >
          <Crew
            pose={mode === "negotiator" ? "negotiator-done" : "reviewer-work"}
            className="h-20 w-24"
          />
          <p className="font-medium">{text.note}</p>
        </div>
        {otherHref && (
          <a
            href={otherHref}
            className="flex items-center gap-4 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {other}
          </a>
        )}
      </div>
    </div>
  );
}
