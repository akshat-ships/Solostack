import { cn } from "@/lib/utils";
import { daysBetween } from "../collections/ageing";
import { remainingCash } from "../collections/collectant-workflow";
import { ladder, lateLine, rungFor } from "./coach";
import { heading, muted, panel } from "./form";
import type { Deal } from "./model";

/** The whole route to the money, and where this case stands on it today. */
export function ChasePlan({ deal, today }: { deal: Deal; today: string }) {
  const c = deal.recovery!;
  const due = c.intake.dueDate;
  const left = remainingCash(c);
  if (!due || due >= today || left <= 0) return null;
  const late = daysBetween(due, today);
  const at = rungFor(late);
  return (
    <section className={panel}>
      <div>
        <h2 className={heading}>The plan to get this paid</h2>
        <p className={muted}>
          {lateLine(late, left)} Each step is yours to take. Nothing is sent for you.
        </p>
      </div>
      <ol className="space-y-1">
        {ladder.map((rung, i) => (
          <li
            key={rung.title}
            aria-current={i === at ? "step" : undefined}
            className={cn("flex gap-4 rounded-lg px-3 py-3", i === at && "bg-secondary")}
          >
            <span className="w-16 shrink-0 text-sm tabular-nums text-muted-foreground">
              Day {rung.from}
            </span>
            <span>
              <span className={cn("block", i === at ? "font-bold" : "font-medium")}>
                {rung.title}
                {i === at && <span className="ml-2 text-sm font-semibold text-info-strong">Now</span>}
              </span>
              {i >= at && <span className={muted}>{rung.how}</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
