"use client";
import { useState } from "react";
import { LiveCrew } from "../crew/live-crew";
import { cn } from "@/lib/utils";
import { watchedClauses } from "./clauses";
import { Field, heading, input, muted, panel } from "./form";

const number = (value: string) => {
  const clean = value.replace(/[,\s₹]/g, "");
  return /^\d{1,9}(\.\d{1,2})?$/.test(clean) ? Number(clean) : 0;
};
const rupees = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4 py-2.5", strong && "font-bold")}>
      <dt className={strong ? "" : "text-muted-foreground"}>{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

const blank = {
  home: "",
  cost: "",
  tax: "",
  billable: "",
  rate: "",
  usage: "",
  hours: "",
  costs: "",
  months: "",
};
export function MyRates() {
  const [v, setV] = useState(blank);
  const box = (key: keyof typeof blank, title: string, hint?: string) => (
    <Field title={title}>
      <input
        className={input + " tabular-nums"}
        inputMode="decimal"
        value={v[key]}
        onChange={(e) => setV({ ...v, [key]: e.target.value })}
      />
      {hint && <span className="text-sm font-normal text-muted-foreground">{hint}</span>}
    </Field>
  );
  const need = number(v.home) + number(v.cost) + number(v.tax);
  const least = number(v.billable) ? need / number(v.billable) : 0;
  const rate = number(v.rate);
  const time = number(v.hours) * rate;
  const usage = number(v.months) * number(v.usage);
  const floor = time + number(v.costs) + usage;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-4">
        <section className={panel}>
          <h2 className={heading}>A normal month</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {box("home", "You want to take home, ₹")}
            {box("cost", "What it costs to run, ₹", "Software, rent, travel, editors")}
            {box("tax", "Put aside for tax, ₹", "Your own estimate. Ask your CA")}
            {box("billable", "Hours you can bill", "Not the hours you work")}
          </div>
          <dl className="divide-y" aria-live="polite">
            <Line label="You need each month" value={need ? rupees(need) : "–"} />
            <Line
              strong
              label="So the least you can charge an hour"
              value={least ? rupees(Math.ceil(least)) : "–"}
            />
          </dl>
        </section>
        <section className={panel}>
          <h2 className={heading}>Your rates</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {box("rate", "Hourly rate, ₹")}
            {box("usage", "Each extra month of usage, ₹")}
          </div>
          {rate > 0 && least > 0 && (
            <p
              role="status"
              className={cn(
                "rounded-lg px-4 py-3 text-sm font-medium",
                rate < least
                  ? "bg-warning-subtle text-warning-strong"
                  : "bg-success-subtle text-success-strong",
              )}
            >
              {rate < least
                ? "This rate is under what your month needs."
                : "This rate covers your month."}
            </p>
          )}
        </section>
      </div>
      <div className="space-y-4">
        <section className={panel}>
          <h2 className={heading}>Try it on a job</h2>
          <div className="grid grid-cols-3 items-end gap-3">
            {box("hours", "Hours")}
            {box("costs", "Costs, ₹")}
            {box("months", "Extra months")}
          </div>
          <dl className="divide-y" aria-live="polite">
            <Line label="Your time" value={rupees(time)} />
            <Line label="Costs" value={rupees(number(v.costs))} />
            <Line label="Usage" value={rupees(usage)} />
            <Line strong label="Your floor" value={rupees(floor)} />
          </dl>
        </section>
        <aside className="flex items-center gap-4 rounded-2xl border bg-crew-negotiator-panel p-4">
          <LiveCrew pose="negotiator-work" className="h-20 w-24" />
          <p className="font-medium">
            These numbers stay on this page and clear when you leave. Note your hourly rate and use it
            when you check an offer.
          </p>
        </aside>
      </div>
    </div>
  );
}

// Each line matches a check in terms.ts or clauses.ts. Nothing is listed that isn't checked.
const watched = [
  ["Work with no limit", "“Unlimited changes” or “until satisfied”"],
  ["No number of revisions", "The scope doesn’t say how many rounds of changes"],
  ["Usage forever or everywhere", "Perpetual use, buyouts and all rights"],
  ["Paid ads", "Boosting, whitelisting and other paid use of your work"],
  ["Exclusivity", "Work you’d have to turn down for someone else"],
  ["Missing usage", "Where the work appears and for how long isn’t written down"],
  ["Payment only after someone else pays", "Common with agencies"],
  ["Payment waiting on approval", "Nobody named to approve, or no time limit"],
  ["Missing payment date", "Nothing says when the money is due"],
];
export function WatchedTerms() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
      <section className={panel}>
        <h2 className={heading}>I tell you when I see</h2>
        <ul className="divide-y">
          {watched.map(([title, line]) => (
            <li key={title} className="py-3">
              <p className="font-semibold">{title}</p>
              <p className={muted}>{line}</p>
            </li>
          ))}
        </ul>
        <h2 className={heading}>In a full agreement, I also look for</h2>
        <ul className="divide-y">
          {watchedClauses.map(([title, why]) => (
            <li key={title} className="py-3">
              <p className="font-semibold">{title}</p>
              <p className={muted}>{why}</p>
            </li>
          ))}
        </ul>
      </section>
      <aside className="flex items-center gap-4 rounded-2xl border bg-crew-reviewer-panel p-4">
        <LiveCrew pose="reviewer-work" className="h-20 w-24" />
        <p className="font-medium">
          I look for these words in the terms you add. I can miss things, so read the original too. I
          don’t give legal advice.
        </p>
      </aside>
    </div>
  );
}
