"use client";
import { useState } from "react";
import { ArrowRight, CircleCheck, Clock3 } from "lucide-react";

const states = [
  {
    label: "Promised",
    received: 0,
    note: "The agency promised Friday. Check your bank after the agreed date before sending another message.",
  },
  {
    label: "Part-paid",
    received: 20000,
    note: "You confirmed a ₹20,000 credit. Ask the agency when it will release the remaining ₹15,000.",
  },
  {
    label: "Refused",
    received: 0,
    note: "Keep the balance open. Review the reason for refusal alongside the agency’s approval and delivery record.",
  },
  {
    label: "Paid",
    received: 35000,
    note: "You confirmed the full amount in your bank. Close the case and stop follow-ups.",
  },
];
const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
export function CollectantExample() {
  const [current, setCurrent] = useState(states[1]);
  return (
    <section
      className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm"
      aria-label="Example payment"
    >
      <div className="space-y-5 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold">Campaign fee</h2>
          <span className="rounded-lg bg-muted px-2 py-1 text-xs font-medium">Example case</span>
        </div>
        <div
          className="flex flex-wrap gap-1 rounded-lg bg-background p-1"
          role="group"
          aria-label="Try a payment status"
        >
          {states.map((s) => (
            <button
              key={s.label}
              aria-pressed={current === s}
              className="min-h-11 flex-1 whitespace-nowrap rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-card aria-pressed:text-info-strong aria-pressed:shadow-sm"
              onClick={() => setCurrent(s)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          <dl className="flex flex-wrap justify-between gap-3">
            <div>
              <dt className="text-sm text-muted-foreground">Still due</dt>
              <dd className="font-mono text-2xl font-medium">
                {rupees.format(35000 - current.received)}
              </dd>
            </div>
            <div className="text-right">
              <dt className="text-sm text-muted-foreground">Received</dt>
              <dd className="font-mono text-2xl font-medium text-success-strong">
                {rupees.format(current.received)}
              </dd>
            </div>
          </dl>
          <div className="my-5 h-2 overflow-hidden rounded-full bg-primary" aria-hidden>
            <div
              className="ml-auto h-full bg-success transition-[width]"
              style={{ width: current.received / 350 + "%" }}
            />
          </div>
          <div className="flex min-h-28 items-start gap-3 rounded-lg bg-info-subtle p-4">
            {current.received === 35000 ? (
              <CircleCheck className="mt-1 size-4 shrink-0 text-success-strong" />
            ) : (
              <Clock3 className="mt-1 size-4 shrink-0 text-info-strong" />
            )}
            <p className="text-sm leading-relaxed">
              <strong className="mb-1 block font-semibold">Next step</strong>
              {current.note}
            </p>
          </div>
        </div>
      </div>
      <p className="flex items-start gap-2 border-t px-5 py-4 text-sm text-muted-foreground sm:px-7">
        <ArrowRight className="mt-0.5 size-4 shrink-0" />
        Clients pay you directly. You confirm receipts and choose when to follow up.
      </p>
    </section>
  );
}
