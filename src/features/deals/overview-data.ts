import { cashReceived } from "../collections/collectant-workflow";
import type { workQueue } from "./recovery";

export type QueueRows = ReturnType<typeof workQueue>;
export function overviewData(rows: QueueRows) {
  const tracked = rows.filter((r) => r.d.recovery);
  const open = tracked.filter((r) => r.open > 0);
  const today = tracked.filter((r) => r.queue === "Today");
  const upcoming = tracked.filter((r) => r.queue === "Waiting" && r.review);
  const total = open.reduce((sum, r) => sum + r.open, 0);
  const received = tracked.reduce((sum, r) => sum + cashReceived(r.d.recovery!), 0);
  const overdue = open.filter((r) => r.overdue > 0);
  const pastDue = overdue.reduce((sum, r) => sum + r.open, 0);
  const settled = tracked.filter((r) => r.queue === "Settled").length;
  const deductions = tracked.reduce(
    (sum, r) => sum + (r.d.deduction?.verified ? r.d.deduction.amount : 0),
    0,
  );
  return { tracked, open, today, upcoming, total, received, overdue, pastDue, settled, deductions };
}
