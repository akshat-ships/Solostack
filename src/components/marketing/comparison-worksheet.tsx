"use client";

import { useState } from "react";

type Check = { title: string; detail: string; received: string; open: string };

export function ComparisonWorksheet({ name, checks }: { name: string; checks: Check[] }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const reviewed = checks.filter((c) => answers[c.title]);
  const manual = reviewed.filter((c) => answers[c.title] === "manual");
  const missing = reviewed.filter((c) => answers[c.title] === "missing");
  return (
    <section className="overflow-hidden rounded-band border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b p-5 sm:p-7">
        <div>
          <h2 className="font-display text-xl font-semibold">Payment follow-up checklist</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The balances come from the Collectant demo. Your answers stay on this page.
          </p>
        </div>
        <button
          type="button"
          disabled={!reviewed.length}
          onClick={() => setAnswers({})}
          className="min-h-11 min-w-11 text-sm font-medium text-primary hover:underline disabled:text-muted-foreground"
        >
          Reset
        </button>
      </div>
      <ol className="divide-y">
        {checks.map((check, i) => (
          <li
            key={check.title}
            className="grid items-center gap-5 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_14rem_12rem] lg:gap-10"
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 text-sm font-semibold text-primary" aria-hidden>
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="font-semibold">{check.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{check.detail}</p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 lg:text-right">
              {[
                ["Received", check.received],
                ["Still due", check.open],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-1 text-base tabular-nums font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              {name}
              <span className="sr-only"> · {check.title}</span>
              <select
                className="h-11 min-w-0 rounded-sm border border-input bg-background px-3 text-base font-normal focus-visible:ring-2 focus-visible:ring-ring"
                value={answers[check.title] ?? ""}
                onChange={(event) => {
                  const value = event.target.value;
                  setAnswers((current) => ({ ...current, [check.title]: value }));
                }}
              >
                <option value="">Not checked</option>
                <option value="built-in">Built in</option>
                <option value="manual">Manual step</option>
                <option value="missing">Couldn’t do this</option>
              </select>
            </label>
          </li>
        ))}
      </ol>
      <div role="status" className="space-y-1 border-t bg-muted p-5 text-sm sm:px-7">
        <p className="font-semibold">
          {reviewed.length} of {checks.length} checked
        </p>
        {reviewed.length > 0 && (
          <p>
            Built in · {reviewed.length - manual.length - missing.length} &nbsp; Manual · {manual.length}{" "}
            &nbsp; Unavailable · {missing.length}
          </p>
        )}
        {(missing[0] ?? manual[0]) && (
          <p>Try this step in the sample case next: {(missing[0] ?? manual[0]).title.toLowerCase()}.</p>
        )}
      </div>
    </section>
  );
}
