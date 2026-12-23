"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { remainingCash } from "../collections/collectant-workflow";
import { blockers, money, type Deal } from "./model";
import { heading, muted, panel } from "./form";
import { outcomes, percent } from "./outcomes";

export const chip =
  "min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background";

export function OutcomePanel({ records, today }: { records: Deal[]; today: string }) {
  const [days, setDays] = useState(30);
  const stats = outcomes(records, today);
  if (!stats.projects) return null;
  const period = stats.periods.find((p) => p.days === days)!;
  const open = records.filter((d) => d.recovery && remainingCash(d.recovery) > 0);
  const total = open.reduce((sum, d) => sum + remainingCash(d.recovery!), 0);
  const reasons = new Map<string, number>();
  for (const d of open) {
    const reason = blockers[d.recovery!.policy.blocker];
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={heading}>Money received</h2>
          <div className="flex gap-2" role="group" aria-label="Time since you added the case">
            {stats.periods.map((p) => (
              <button
                key={p.days}
                type="button"
                className={chip}
                aria-pressed={p.days === days}
                onClick={() => setDays(p.days)}
              >
                {p.days} days
              </button>
            ))}
          </div>
        </div>
        {period.projects ? (
          <>
            <p className="figure text-4xl text-success-strong">{percent(period.credited, period.opening)}</p>
            <div className="h-2 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-success"
                style={{
                  width: (100 * period.credited) / period.opening + "%",
                }}
              />
            </div>
            <p>
              {money(period.credited)} of {money(period.opening)} arrived within {days} days, across{" "}
              {period.projects} {period.projects === 1 ? "project" : "projects"}.
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">
            No project has been tracked for {days} days yet. This fills in as your cases get older.
          </p>
        )}
        <p className={muted}>
          Counts only projects tracked for at least {days} days, using the day you logged each credit. It
          can’t show how much of this Stackivo caused.
        </p>
      </section>
      <div className="space-y-4">
        <section className={cn(panel, "space-y-3")}>
          <h2 className={heading}>Still open</h2>
          <p className="figure text-2xl">{money(total)}</p>
          {reasons.size > 0 && (
            <ul className="divide-y">
              {[...reasons]
                .sort((a, b) => b[1] - a[1])
                .map(([reason, count]) => (
                  <li key={reason} className="flex justify-between gap-4 py-2.5">
                    <span className="text-muted-foreground">{reason}</span>
                    <span className="font-semibold tabular-nums">{count}</span>
                  </li>
                ))}
            </ul>
          )}
          <p className={muted}>
            {stats.checks} to check in your bank, {stats.disputes} disputed, {stats.refusals} refused.
          </p>
        </section>
        <section className={cn(panel, "space-y-2")}>
          <h2 className={heading}>Your time</h2>
          <p className="figure text-2xl">{stats.minutes} min</p>
          <p className={muted}>
            {stats.followUps} {stats.followUps === 1 ? "follow-up" : "follow-ups"} logged
            {stats.followUps > 0 && ", " + stats.timed + " with a time"}. Add minutes when you log one.
          </p>
        </section>
      </div>
    </div>
  );
}
