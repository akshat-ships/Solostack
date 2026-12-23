import { daysBetween } from "../collections/ageing";
import { remainingCash } from "../collections/collectant-workflow";
import { openingAmount, type Deal } from "./model";

// A correction restates its original credit. Only mature projects enter a
// window. A payment report, invoice, offer or promise contributes no cash.
export function outcomes(deals: Deal[], today: string) {
  const periods = [30, 90].map((days) => ({ days, projects: 0, opening: 0, credited: 0 }));
  let projects = 0,
    refusals = 0,
    checks = 0,
    disputes = 0,
    followUps = 0,
    timed = 0,
    minutes = 0;
  for (const d of deals) {
    const c = d.recovery;
    if (!c) continue;
    const opening = d.entries.find(
      (e) => e.change.type === "collect" || (e.change.type === "start" && e.change.opening),
    );
    if (!opening || today < opening.on) continue;
    projects++;
    if (c.refusal && remainingCash(c) > 0) refusals++;
    if (c.pendingClaim) checks++;
    if (c.policy.disputed) disputes++;
    for (const { change: e } of d.entries) {
      if (e.type !== "update" || e.action !== "sent") continue;
      followUps++;
      if (e.minutes !== undefined) {
        timed++;
        minutes += e.minutes;
      }
    }
    const age = daysBetween(opening.on, today);
    for (const period of periods) {
      if (age < period.days) continue;
      period.projects++;
      period.opening += openingAmount(d);
      for (const receipt of c.receipts) {
        if (daysBetween(opening.on, receipt.on) <= period.days) period.credited += receipt.amountMinor;
      }
    }
  }
  return { projects, refusals, checks, disputes, followUps, timed, minutes, periods };
}
export function percent(credited: number, opening: number) {
  if (!opening) return "—";
  if (credited === opening) return "100%";
  const label = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 2 }).format(
    credited / opening,
  );
  if (label === "100%") return ">99.99%";
  if (label === "0%" && credited > 0) return "<0.01%";
  return label;
}
