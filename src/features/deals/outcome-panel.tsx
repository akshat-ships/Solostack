import { money, type Deal } from "./model";
import { outcomes, percent } from "./outcomes";
export function OutcomePanel({
  records,
  today,
  expanded,
}: {
  records: Deal[];
  today: string;
  expanded?: boolean;
}) {
  const stats = outcomes(records, today);
  if (!stats.projects) return null;
  return (
    <details open={expanded} className="rounded-lg border bg-card px-4 sm:px-6">
      <summary className="py-4 cursor-pointer font-medium">Recovery and follow-up time</summary>
      <div className="space-y-4 pb-5">
        <p className="text-sm text-muted-foreground">
          Across {stats.projects} tracked {stats.projects === 1 ? "project" : "projects"} ·{" "}
          {stats.checks} transfers to check · {stats.refusals} unresolved refusals · {stats.disputes}{" "}
          open disputes
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {stats.periods.map((p) => (
            <div className="rounded-lg bg-background p-4 space-y-1" key={p.days}>
              <h3 className="text-sm font-medium">Credits by day {p.days}</h3>
              {p.projects ? (
                <>
                  <p className="text-xl font-mono">{percent(p.credited, p.opening)}</p>
                  <p className="text-sm">
                    {money(p.credited)} of {money(p.opening)} across {p.projects}{" "}
                    {p.projects === 1 ? "project" : "projects"}
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No projects tracked for {p.days} days yet.
                </p>
              )}
            </div>
          ))}
        </div>
        <div>
          <p className="font-medium text-sm">
            {stats.followUps} manual {stats.followUps === 1 ? "follow-up" : "follow-ups"} logged
          </p>
          <p className="text-muted-foreground text-sm">
            {stats.timed
              ? stats.minutes + " min recorded for " + stats.timed + " of " + stats.followUps + "."
              : "No time entries yet."}{" "}
            Add minutes when logging a follow-up.
          </p>
        </div>
        <p className="text-sm text-muted-foreground">
          Each window includes projects tracked for at least that long. Credits use the day you logged
          them and reflect later corrections. These figures cannot show how much Stackivo caused you to
          recover.
        </p>
      </div>
    </details>
  );
}
