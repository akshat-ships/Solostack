import { z } from "zod";
export type ScheduledReview = { queue: string; review: string | null };

// All-day dates, grouped across deals. No project IDs, names, payment details,
// attendees, network links or automatic scheduling instructions.
export function calendarText(rows: ScheduledReview[], today: string, at: Date) {
  const date = z.string().date();
  date.parse(today);
  const days = new Set(
    rows
      .filter((r) => r.queue === "Waiting" && r.review && r.review > today)
      .map((r) => date.parse(r.review)),
  );
  if (!days.size) throw Error("No upcoming checks.");
  const created = at.toISOString().split(".")[0].replace(/[-:]/g, "") + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Stackivo//Private reviews//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const day of Array.from(days).sort()) {
    const compact = day.replaceAll("-", "");
    lines.push(
      "BEGIN:VEVENT",
      "UID:stackivo-review-" + compact + "@stackivo.invalid",
      "DTSTAMP:" + created,
      "DTSTART;VALUE=DATE:" + compact,
      "SUMMARY:Review payments in Stackivo",
      "CLASS:PRIVATE",
      "TRANSP:TRANSPARENT",
      "DESCRIPTION:Open Deals to check current balances and any replies.",
      "END:VEVENT",
    );
  }
  return [...lines, "END:VCALENDAR", ""].join("\r\n");
}
