"use client";

import * as React from "react";
import { estimateInterest, type Mode } from "./interest";
import { ToolInlineCta } from "./tool-page";

function dateInIndia(daysAgo = 0): string {
  const d = new Date(Date.now() + 330 * 60_000 - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function LatePaymentCalculator() {
  const [principal, setPrincipal] = React.useState("35000");
  const [rate, setRate] = React.useState("0");
  const [dueDate, setDueDate] = React.useState(() => dateInIndia(30));
  const [asOfDate, setAsOfDate] = React.useState(() => dateInIndia());
  const [mode, setMode] = React.useState<Mode>("simple");
  const result = estimateInterest(principal, rate, dueDate, asOfDate, mode);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
      {/* --- Inputs ------------------------------------------------------ */}
      <div className="min-w-0 rounded-band border p-5 sm:p-8">
        <h2 className="font-sans text-lg font-semibold tracking-normal">Invoice details</h2>

        <div className="mt-6 space-y-5">
          <label className="block">
            <span className="text-base font-semibold">Outstanding invoice amount</span>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-sm text-muted-foreground">₹</span>
              <input
                type="number"
                inputMode="decimal"
                value={principal}
                step="0.01"
                min={0}
                onChange={(e) => setPrincipal(e.target.value)}
                className="h-12 min-w-0 w-full rounded-lg border border-input bg-background px-3 text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
          </label>

          <label className="block">
            <span className="text-base font-semibold">Invoice due date</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1.5 h-12 min-w-0 w-full rounded-lg border border-input bg-background px-3 text-base focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </label>

          <label className="block">
            <span className="text-base font-semibold">Calculate interest as of</span>
            <input
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value)}
              className="mt-1.5 h-12 min-w-0 w-full rounded-lg border border-input bg-background px-3 text-base focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </label>

          <label className="block">
            <span className="text-base font-semibold">Annual interest rate (%)</span>
            <input
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="mt-1.5 h-12 w-full rounded-lg border border-input bg-background px-3 text-base tabular-nums focus:ring-2 focus:ring-primary/40"
            />
            <span className="mt-1.5 block text-sm text-muted-foreground">
              Use the rate in your agreement. Leave it at zero if you’re unsure.
            </span>
          </label>

          <fieldset>
            <legend className="text-base font-semibold">Interest type</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {(["compound", "simple"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={`h-12 rounded-lg border text-sm font-medium capitalize transition ${
                    mode === m
                      ? "border-foreground bg-foreground text-background"
                      : "bg-background hover:bg-muted"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {mode === "compound"
                ? "Monthly compounding uses an average month of 30.4375 days, including fractional months."
                : "Simple interest uses a 365-day year."}
            </p>
          </fieldset>
        </div>
      </div>

      <section className="min-w-0 rounded-band bg-muted p-5 sm:p-8" aria-live="polite">
        <h2 className="font-sans text-lg font-semibold tracking-normal">Estimated interest</h2>
        {result.error ? (
          <p className="mt-4 text-sm text-destructive">{result.error}</p>
        ) : (
          <>
            <p className="mt-4 break-words font-display text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">
              ₹{formatINR(result.interest)}
            </p>
            <dl className="mt-6 space-y-3 text-sm">
              <Row label="Days overdue" value={String(result.days)} />
              <Row label="Unpaid balance" value={`₹${formatINR(result.principal)}`} />
              <Row label="Interest" value={`₹${formatINR(result.interest)}`} />
              <Row label="Estimated total" value={`₹${formatINR(result.total)}`} bold />
            </dl>
            <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
              Confirm the rate and dates with your client before requesting interest. The calculation
              stays on this page.
            </p>
            <ToolInlineCta
              resultLine={`₹${formatINR(result.principal)} unpaid`}
              ctaText="track this balance separately in Collectant"
              toolSlug="late-payment-interest-calculator"
            />
          </>
        )}
      </section>
    </div>
  );
}

function Row({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <dt className={bold ? "font-semibold" : "text-muted-foreground"}>{label}</dt>
      <dd
        className={`min-w-0 break-words tabular-nums ${bold ? "text-base font-bold" : "font-medium"}`}
      >
        {value}
      </dd>
    </div>
  );
}

function formatINR(n: number): string {
  return n.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
