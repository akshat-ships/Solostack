const short = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export const shortDate = (day: string) => short.format(new Date(day + "T00:00:00Z"));
