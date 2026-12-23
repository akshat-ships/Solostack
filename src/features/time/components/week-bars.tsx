import { dateKeyFromISO, formatDuration, localDateKey } from "../types";
import type { TimeEntryRecord } from "../server";

/** The last seven days, split into hours you can bill and hours you can't. */
export function WeekBars({ entries }: { entries: TimeEntryRecord[] }) {
  const now = new Date();
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i);
    const key = localDateKey(date);
    const mine = entries.filter((entry) => dateKeyFromISO(entry.startedAt) === key);
    const total = mine.reduce((sum, e) => sum + e.durationSeconds, 0);
    const billable = mine.reduce((sum, e) => sum + (e.billable ? e.durationSeconds : 0), 0);
    return {
      key,
      name: date.toLocaleDateString("en-IN", { weekday: "short" }),
      total,
      billable,
      other: total - billable,
    };
  });
  const most = Math.max(...days.map((day) => day.total), 1);
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Your last seven days</h2>
        <p className="flex gap-4 text-sm">
          <span className="flex items-center gap-2">
            <span aria-hidden className="h-2 w-4 rounded-full bg-category-operations" /> Billable
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden className="h-2 w-4 rounded-full bg-category-operations/35" /> Not billable
          </span>
        </p>
      </div>
      <ul className="grid grid-cols-7 gap-2 sm:gap-5">
        {days.map((day) => (
          <li key={day.key} className="min-w-0 text-center">
            <span className="sr-only">
              {day.name}: {formatDuration(day.billable, { compact: true }) || "0m"} billable,{" "}
              {formatDuration(day.other, { compact: true }) || "0m"} not billable
            </span>
            <div aria-hidden>
              <div className="flex h-40 flex-col justify-end gap-1">
                {day.total > 0 && (
                  <span className="figure text-xs font-semibold">
                    {formatDuration(day.total, { compact: true })}
                  </span>
                )}
                {day.other > 0 && (
                  <div
                    className="rounded-lg bg-category-operations/35"
                    style={{ height: `${(day.other / most) * 75}%` }}
                  />
                )}
                {day.billable > 0 && (
                  <div
                    className="rounded-lg bg-category-operations"
                    style={{ height: `${(day.billable / most) * 75}%` }}
                  />
                )}
                {day.total === 0 && <div className="h-1 rounded-full bg-muted" />}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{day.name}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
