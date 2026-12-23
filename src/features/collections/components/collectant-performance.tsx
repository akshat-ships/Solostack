"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { PerformanceReport } from "../collectant-performance";

const labels = { standard: "Standard draft", edited: "Custom wording", owner: "Payment owner", cutoff: "Processing cutoff",
  thread: "Existing conversation", brief: "Brief status check" };
function rate(n: number, total: number) {
  if (!total) return "—";
  if (n === total) return "100%";
  const rounded = (n * 100 / total).toFixed(1);
  return rounded === "100.0" ? ">99.9%" : n && rounded === "0.0" ? "<0.1%" : Number(rounded) + "%";
}
const cases = (n: number) => n + (n === 1 ? " case" : " cases");
const duration = (value: number | null) => value === null ? "—" : value + (value === 1 ? " day" : " days");

export function CollectantPerformance({ report, today }: { report: PerformanceReport; today: string }) {
  const [index, select] = useState(0);
  const group = report[index] ?? report[0];
  if (!group) return <p>No cases yet. Add an invoice to start tracking receipts and follow-ups.</p>;
  const money = (minor: number) => formatMoney(minor / 100, group.currency);
  const metrics = [
    ["Recorded recovery", rate(group.received, group.initial), money(group.received) + " of " + money(group.initial)],
    ["Open balance", money(group.open), money(group.openOverdue) + " past due"],
    ["Closed unpaid balance", money(group.closedBalance), "Included in starting balance"],
    ["Median time to first receipt", duration(group.firstDays), "From enrollment · " + cases(group.withReceipts)],
    ["Median days past due", duration(group.delay), "At final receipt · " + cases(group.fullyReceived)],
    ["Review actions", String(group.steps), (group.steps / group.cases).toFixed(1) + " per case"],
  ];
  return <section className="space-y-5 text-sm" aria-label="Collection performance">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Collection performance</h2>
        <p className="text-muted-foreground">Through {today} IST · {group.currency} · {cases(group.cases)}</p></div>
      {report.length > 1 && <div className="flex flex-wrap gap-2">{report.map((r,i) =>
        <Button type="button" size="lg" key={r.currency} variant={r === group ? "default" : "outline"}
          aria-pressed={r === group} onClick={() => select(i)}>{r.currency}</Button>)}</div>}
    </div>
    <p>These figures use operator-recorded receipts. Bank verification is unavailable. Recording dates may differ from transfer dates.</p>
    <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-3">
      {metrics.map(([label, value, note]) => <div key={label} className="min-w-0 bg-card p-4">
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="my-1 break-words text-xl font-semibold tabular-nums">{value}</dd>
        <dd className="text-xs text-muted-foreground">{note}</dd>
      </div>)}
    </dl>
    <div className="space-y-2">
      <h3 className="font-semibold">Recovery since enrollment</h3>
      <p className="text-muted-foreground">Each row includes only cases with the full observation period. The groups can differ.</p>
      {group.milestones.map(m => <div key={m.window} className="space-y-2 border-b py-3">
        <div className="flex flex-wrap justify-between gap-2 tabular-nums"><span>Day {m.window} · {m.cases} eligible</span>
          {m.cases ? <span>{money(m.received)} of {money(m.initial)} · <strong>{rate(m.received, m.initial)}</strong></span>
            : <span className="text-muted-foreground">No complete window yet</span>}</div>
        {!!m.cases && <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full rounded-full bg-primary" style={{ width: (100 * m.received / m.initial) + "%" }} /></div>}
      </div>)}
    </div>
    <div className="space-y-2">
      <h3 className="font-semibold">Follow-up activity</h3>
      <p>{group.delivered} delivered · {group.bounced} bounced · {group.answered} with linked replies ({rate(group.answered, group.delivered)})</p>
      <p className="text-muted-foreground">Review actions count recorded case steps, wording reviews and contact approvals. Approving both together counts once. Time and manual contacts are reported separately below.</p>
    </div>
    <div className="space-y-2">
      <h3 className="font-semibold">First delivered email · 14-day outcomes</h3>
      {!group.strategies.length ? <p>No delivered emails recorded.</p> : <>
        <p className="text-muted-foreground">Each case appears once under the wording of its first delivered email. Recovery uses the balance still due at delivery. Other follow-ups and differences between cases can affect the results.</p>
        <div className="overflow-x-auto"><table className="w-full text-right tabular-nums">
          <thead><tr>{["Wording", "Cases", "Eligible", "Linked reply", "Any receipt", "Paid in full", "Balance recovered"].map(h =>
            <th key={h} className="whitespace-nowrap px-2 py-3 font-medium first:text-left">{h}</th>)}</tr></thead>
          <tbody>{group.strategies.map(s => <tr key={s.key} className="border-t">
            <th scope="row" className="px-2 py-3 text-left font-medium">{labels[s.key]}</th>
            <td className="px-2">{s.total}</td><td className="px-2">{s.cases}</td>
            {[s.replied, s.paid, s.settled].map((n,i) => <td key={i} className="whitespace-nowrap px-2">{s.cases ? n + " · " + rate(n, s.cases) : "—"}</td>)}
            <td className="whitespace-nowrap px-2 py-2">{s.cases ? <>
              <strong>{rate(s.received, s.balance)}</strong>
              <span className="block text-xs text-muted-foreground">{money(s.received)} of {money(s.balance)}</span>
            </> : "—"}</td>
          </tr>)}</tbody>
        </table></div>
        <p className="text-xs text-muted-foreground">Only cases with 14 full days after first delivery contribute to rates. Partial receipts count toward recovered money. A dash means no eligible cases.</p>
        <h3 className="pt-3 font-semibold">Chasing effort through day 14</h3>
        <p className="text-muted-foreground">Repeat deliveries are counted automatically. The other columns show median reported totals per case and how many eligible cases supplied each total.</p>
        <div className="overflow-x-auto"><table className="w-full text-right tabular-nums">
          <thead><tr>{["Wording", "Repeat deliveries per case", "Freelancer minutes", "Operator minutes", "Manual contacts"].map(h =>
            <th key={h} className="px-2 py-3 font-medium first:text-left">{h}</th>)}</tr></thead>
          <tbody>{group.strategies.map(s => <tr key={s.key} className="border-t">
            <th scope="row" className="px-2 py-3 text-left font-medium">{labels[s.key]}</th>
            <td className="px-2">{s.cases ? (s.repeats / s.cases).toFixed(2) : "—"}</td>
            {[s.freelancer, s.operator, s.manual].map((metric,i) => <td key={i} className="whitespace-nowrap px-2 py-2">
              {metric.median ?? "—"}
              {!!s.cases && <span className="block text-xs text-muted-foreground">{metric.reported} of {s.cases} reported</span>}
            </td>)}
          </tr>)}</tbody>
        </table></div>
        <p className="text-xs text-muted-foreground">Enter time and outside contacts on each eligible case. Blanks are excluded. These figures cannot establish time saved or additional payments caused by a strategy.</p>
      </>}
    </div>
  </section>;
}
