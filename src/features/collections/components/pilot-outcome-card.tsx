import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/format";
import type { PilotOutcome } from "../pilot-outcomes";

export function PilotOutcomeCard({ outcome }: { outcome: PilotOutcome }) {
  return <Card><CardContent className="space-y-4 p-4 sm:p-6">
    <div><h2 className="text-lg font-semibold">Payment outcomes</h2><p className="text-sm text-muted-foreground">Cash recorded in the invoice ledger after enrolment. This is not proof of additional recovery caused by the pilot.</p></div>
    {outcome.status === "unavailable" ? <div className="space-y-2"><p className="font-medium">Outcome not measurable</p><p className="text-sm text-muted-foreground">{outcome.reason === "no_baseline" ? "This case predates baseline capture. No historical baseline has been invented." : outcome.reason === "cancelled" ? "The invoice was cancelled; review any refunds separately." : "The baseline and current ledger need reconciliation before reporting a cash outcome."}</p>{outcome.initialCash !== null && <p className="text-sm">Cash outstanding at enrolment: {formatMoney(outcome.initialCash, outcome.currency)}</p>}</div> : <>
      <div className="grid gap-4 sm:grid-cols-2"><div><p className="text-sm text-muted-foreground">Cash outstanding at enrolment</p><p className="font-mono text-xl font-medium tabular-nums">{formatMoney(outcome.initialCash, outcome.currency)}</p></div><div><p className="text-sm text-muted-foreground">Cash recorded after enrolment</p><p className="font-mono text-xl font-medium tabular-nums">{formatMoney(outcome.postEnrolmentCash, outcome.currency)}</p></div></div>
      <dl className="divide-y border-t border-border">{outcome.windows.map((window) => <div key={window.days} className="flex flex-wrap items-center justify-between gap-2 py-3"><dt className="text-sm font-medium">Within {window.days} days</dt><dd className="text-sm tabular-nums">{window.mature && window.cash !== null ? formatMoney(window.cash, outcome.currency) : "Window not complete"}</dd></div>)}</dl>
      <p className="text-xs text-muted-foreground">Excludes pre-enrolment payments, TDS, credit notes and potential overpayments. Values may change if the ledger is corrected.</p>
    </>}
  </CardContent></Card>;
}
