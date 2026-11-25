/**
 * Day counts in India time. Stackivo's users and their clients live in IST,
 * so "N days overdue" must roll over at IST midnight everywhere — the money
 * brief already does; anything counting from UTC is a day behind between
 * 00:00 and 05:30 IST. Pure, safe on server and client.
 */

const DAY = 86_400_000;

/** YYYY-MM-DD for `when` on the IST calendar. */
export function istDate(when: Date = new Date()): string {
  return when.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/** Whole days from the IST calendar date `dueDate` (YYYY-MM-DD…) to today in IST; negative if in the future. */
export function istDaysSince(dueDate: string, now: Date = new Date()): number {
  const due = dueDate.slice(0, 10);
  const today = istDate(now);
  const diff = Date.parse(`${today}T00:00:00Z`) - Date.parse(`${due}T00:00:00Z`);
  return Number.isNaN(diff) ? 0 : Math.round(diff / DAY);
}
