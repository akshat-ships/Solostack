import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/format";
import { defaultScenario, planRecovery, type RecoveryScenario } from "../collectant-recovery";
import { collectionPath, parseMinor, remainingCash, type CollectantCase } from "../collectant-workflow";

const selectClass = "h-11 w-full rounded-sm border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm";

function amount(value: string) {
  if (!value.trim()) return null;
  if (/^0+(?:\.0{1,2})?$/.test(value.trim())) return 0;
  return parseMinor(value);
}

export function RecoveryPreview({ current, today, reviewer, hasBankReview }: {
  current: CollectantCase; today: string; reviewer: Parameters<typeof planRecovery>[2]; hasBankReview: boolean;
}) {
  const [priority, setPriority] = useState(defaultScenario.priority);
  const [history, setHistory] = useState(defaultScenario.history);
  const [fee, setFee] = useState("");
  const [offer, setOffer] = useState("");
  if (collectionPath(current) !== "recover") return null;
  const currency = current.intake.currency;
  let inputs: RecoveryScenario | undefined;
  let error = "";
  try {
    const offerMinor = amount(offer);
    if (offerMinor !== null && offerMinor > remainingCash(current)) error = "Enter an offer within the remaining balance.";
    else inputs = { priority, history, feeMinor: amount(fee), offerMinor };
  } catch {
    error = "Use non-negative amounts up to 1 billion with at most two decimal places.";
  }
  const plan = planRecovery(current, today, reviewer, hasBankReview, inputs);
  if (!plan) return null;
  const costs = plan.economics;
  const figures = costs ? [
    ["Full recovery after fee", costs.fullRecoveryNet],
    ["No recovery after fee", costs.noRecoveryNet],
    ["Extra over the offer at full recovery", costs.incrementalNet],
  ] as const : [];

  return <section className="space-y-4 border-t pt-4" aria-labelledby="recovery-title">
    <h4 id="recovery-title" className="text-base font-semibold">Recovery options</h4>
    <p className="text-sm text-muted-foreground">Try a fictional scenario. These assumptions reset when you leave this assessment.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="min-w-0 space-y-2">
        <Label htmlFor="recovery-priority">Seller priority</Label>
        <select className={selectClass} id="recovery-priority" value={priority} onChange={e => setPriority(e.target.value as RecoveryScenario["priority"])}>
          <option value="undecided">Undecided</option><option value="relationship">Preserve the relationship</option><option value="net_cash">Maximise net cash</option>
        </select>
      </div>
      <div className="min-w-0 space-y-2">
        <Label htmlFor="recovery-history">Prior client behaviour</Label>
        <select className={selectClass} id="recovery-history" value={history} onChange={e => setHistory(e.target.value as RecoveryScenario["history"])}>
          <option value="unknown">Unknown</option><option value="resolved_before">Resolved commercially before</option><option value="missed_dates">Repeated missed dates</option>
        </select>
      </div>
      <div className="min-w-0 space-y-2">
        <Label htmlFor="recovery-fee">Fixed all-in fee ({currency})</Label>
        <Input className="h-11" id="recovery-fee" inputMode="decimal" value={fee} onChange={e => setFee(e.target.value)} placeholder="Unknown" />
      </div>
      <div className="min-w-0 space-y-2">
        <Label htmlFor="recovery-offer">Offer to settle the balance ({currency})</Label>
        <Input className="h-11" id="recovery-offer" inputMode="decimal" value={offer} onChange={e => setOffer(e.target.value)} placeholder="No offer supplied" />
      </div>
    </div>
    {error && <p role="alert" className="text-sm text-destructive-strong">{error}</p>}
    {!error && <div aria-live="polite" className="space-y-3 border-l-2 border-primary pl-4 text-sm">
      <p className="font-semibold">{plan.title}</p>
      <p>{plan.why} {plan.next}</p>
      {plan.fallback && <p>{plan.fallback}</p>}
      {costs && <>
        <dl className="space-y-2">{figures.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2">
          <dt>{label}</dt><dd className="ml-auto font-mono tabular-nums">{value === null ? "Unknown" : formatMoney(value / 100, currency)}</dd>
        </div>)}</dl>
        <p className="text-xs text-muted-foreground">The fee applies even if nothing is collected. These scenarios exclude time and delay. Neither outcome is predicted.</p>
      </>}
      <p className="text-xs text-muted-foreground">{plan.attempts} recorded attempts · {plan.evidenceIds.length} reviewed references{plan.reviewOn && ` · Review on ${plan.reviewOn}`}</p>
    </div>}
  </section>;
}
