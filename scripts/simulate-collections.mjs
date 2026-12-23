import { breakEvenSeconds, simulateCollections } from "../src/features/collections/collectant-simulation.ts";

const result = await simulateCollections();
const combined = await simulateCollections("combined");
const separate = await simulateCollections("separate");
const delayed = await simulateCollections("weekly-repeat");
if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ ...result, separate, combined, delayed }, null, 2));
} else {
  const { rows, report, workload: w, timers } = result;
  const money = rupees => "₹" + rupees.toLocaleString("en-IN");
  const schedule = days => days.join(", ") || "—";
  const lines = [
    "# Collectant · 60-day simulation", "",
    "**Synthetic rehearsal.** Every approach receives the same scripted payments and payer events. The comparison measures contact frequency under specific rules. It cannot establish incremental recovery or time saved.", "",
    "## Follow-up workload", "",
    "| Approach | Contact attempts |",
    "|---|---:|",
    "| Collectant with simulated human approval | " + w.attempts + " |",
    "| Weekly manual check | " + w.weekly + " |",
    "| Manual check every three days | " + w.frequent + " |", "",
    "Collectant skipped the third request after an elapsed commitment. It also proposed another request on day three for a payer who paid on day five. The weekly routine avoided that extra request. The net difference against weekly follow-up was zero.", "",
    "The run recorded " + report.delivered + " deliveries, " + report.bounced + " bounce and " + report.answered + " deliveries with linked replies. The worker performed " + timers + " scheduled reassessments. Every delivery record was replayed to test duplicate protection.", "",
    "## Intake, approvals and timing", "",
    "| Workflow | Approval actions | Actions after intake | Total including intake | Contact attempts |",
    "|---|---:|---:|---:|---:|",
    ...[["Separate setup and approvals", separate], ["Combined approval", combined], ["Checks at intake and combined approval", result], ["Same with weekly routine repeats", delayed]].map(([label, run]) =>
      "| " + [label, run.workload.decisions, run.report.steps, run.workload.includingIntake, run.workload.attempts].join(" | ") + " |"), "",
    "Combining wording and contact approval removed " + (separate.report.steps - combined.report.steps) + " saves. Both audit records remain. All routes had current supporting records at approval time.", "",
    "Recording payer evidence and contact permission at intake reduced total saves from " + combined.workload.includingIntake +
      " to " + w.includingIntake + " (" + (100*(1-w.includingIntake/combined.workload.includingIntake)).toFixed(1) +
      "% fewer). All " + report.cases + " cases had both references available. The operator still checks both sources. Each check deferred until later adds one separate save. The simulation assumes no difference in the time needed to find or verify evidence.", "",
    "The timing experiment deferred routine requests until seven days after the previous attempt. The missed promise still received a day-six review. One invoice settled before its second request. Two other cases waited until day 14 for their third request. The simulation does not measure the cost of waiting or the effort of monitoring deferred proposals. The default remains three days.", "",
    "| Changed timeline | Default days | Deferred days |",
    "|---|---|---|",
    ...rows.flatMap((r,i) => schedule(r.attempts) === schedule(delayed.rows[i].attempts) ? [] :
      ["| " + [r.scenario, schedule(r.attempts), schedule(delayed.rows[i].attempts)].join(" | ") + " |"]), "",
    "## First delivered email through day 14", "",
    "| Schedule | Wording | Eligible | Linked reply | Any receipt | Paid in full | New receipts | Balance at delivery | Repeat deliveries |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|",
    ...[["Default", result], ["Weekly routine repeats", delayed]].flatMap(([label, run]) =>
      run.report.strategies.map(s => "| " + [label, s.key, s.cases, s.replied, s.paid, s.settled,
        money(s.received/100), money(s.balance/100), s.repeats].join(" | ") + " |")), "",
    "The first email was delivered on every case except the immediate settlement and the bounced email. The table excludes both. All first deliveries used standard wording, so this run cannot compare different wording. No human time or outside contacts were supplied. The dashboard leaves those medians blank.", "",
    "## Receipt checkpoints", "",
    "| Day | Cases | Recorded receipts | Starting balance | Recorded share |",
    "|---:|---:|---:|---:|---:|",
    ...report.milestones.map(m => "| " + [m.window, m.cases, money(m.received/100), money(m.initial/100), (100*m.received/m.initial).toFixed(1)+"%"].join(" | ") + " |"), "",
    report.fullyReceived + " invoices reached full receipt. The remaining balance includes " + money(report.open/100) + " open and " + money(report.closedBalance/100) + " closed unpaid. All receipts are simulated operator entries. A payer claim, upstream funding report or referral contributes no cash.", "",
    "## Individual timelines", "",
    "Numbers in the approach columns are attempt days from enrollment. A dash means no contact. Each invoice starts at ₹35,000 and is ten days overdue.", "",
    "| Scenario | Collectant | Weekly | Every 3 days | Received | Remaining | Day 60 review |",
    "|---|---|---|---|---:|---:|---|",
    ...rows.map(r => "| " + [r.scenario, schedule(r.attempts), schedule(r.weekly), schedule(r.frequent), money(r.received), money(r.balance), r.outcome].join(" | ") + " |"), "",
    "## How much effort would the drafts need to save?", "",
    "The dashboard counted " + report.steps + " recorded actions after intake. These comprise " + w.eventUpdates + " case updates and " + w.decisions + " combined approvals. A recorded action can take several interactions. Neither record counts nor CPU time measure human effort.", "",
    "At equal attempt counts, multiply the number of additional actions by assumed seconds per action and divide by attempts. The table shows the time each draft would need to save to offset that work, assuming other work takes the same time in each approach.", "",
    "| Assumed time per extra action | Only approvals extra | All saves including intake extra |",
    "|---:|---:|---:|",
    ...[15,30,60].map(seconds => "| " + seconds + " s | " + [w.decisions,w.includingIntake].map(n => Math.ceil(breakEvenSeconds(w.attempts,n,seconds))+" s").join(" | ") + " |"), "",
    "These are sensitivity examples, rounded up. Actual additional work is unknown. The comparison excludes onboarding, monitoring, off-platform conversations and unlogged reviews. Measure creditor and operator minutes separately in the [supervised pilot](stackivo-collections-pilot-protocol.md). Compare actual reply and receipt delays during the pilot before changing the interval.", "",
    "## Reproduce the run", "",
    "Run `npm run --silent simulate:collections` for this report or append ` -- --json` for the raw results. The command runs in disposable PGlite using a simulated database clock. It exercises the case journal, evidence, wording and contact checks, delivery records, timers and performance query. No production connection, model call, email or real referral is involved.", "",
    "The simulation processes that day’s events before checks. It accepts every eligible proposal after passing the review steps. The two manual rules start on day zero, skip active promises through the promised date, and stop at settlement, bounce, objection, refusal, dispute, pending claim, pause, closure or referral. Both cap attempts at three. Their schedules are hypothetical. The cases are deliberately selected edge conditions with equal balances, so their mix and recovery percentages cannot be extrapolated to customers.",
  ];
  console.log(lines.join("\n"));
}
