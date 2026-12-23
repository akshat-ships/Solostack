"use client";
import { useState } from "react";
import { Crew, type CrewPose } from "@/features/crew/crew";
import { pill, siteHeading } from "../site";

const steps: { tab: string; pose: CrewPose; said: string; status: string; text: string }[] = [
  {
    tab: "Reads the chat",
    pose: "collectant-work",
    said: "It is with approvals. Will update you.",
    status: "Nobody has named the approver",
    text: "Paste what your client said. Collectant picks out the details and helps you see what’s really holding it up.",
  },
  {
    tab: "Shows you one message",
    pose: "collectant-ask",
    said: "Who is approving it, and when should I expect it?",
    status: "Waiting for your yes",
    text: "You see the words before anyone else does. Change them, or say no.",
  },
  {
    tab: "Watches the date",
    pose: "collectant-wait",
    said: "Released on Wednesday.",
    status: "Looks again on Wednesday",
    text: "You send it from your own number or email. Collectant remembers when to look again.",
  },
  {
    tab: "Checks it landed",
    pose: "collectant-paid",
    said: "₹15,000 credited",
    status: "You confirmed it",
    text: "“We’ve paid” isn’t paid. A case closes when you see the money in your bank.",
  },
];

export function PaymentSteps() {
  const [current, setCurrent] = useState(steps[0]);
  return (
    <section id="workflow" className="scroll-mt-24 space-y-6">
      <h2 className={siteHeading}>Watch one late payment move</h2>
      <div role="group" aria-label="Steps" className="flex flex-wrap gap-2">
        {steps.map((s) => (
          <button
            key={s.tab}
            type="button"
            aria-pressed={s === current}
            onClick={() => setCurrent(s)}
            className={pill}
          >
            {s.tab}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-8 rounded-band bg-muted p-6 sm:p-10">
        <Crew pose={current.pose} className="size-[190px] max-w-full" />
        <div
          aria-live="polite"
          className="flex min-h-[190px] flex-[1_1_300px] flex-col items-start justify-center gap-3.5"
        >
          <p className="rounded-2xl rounded-bl-sm border bg-card px-5 py-3.5 text-lg font-semibold">
            {current.said}
          </p>
          <span className="rounded-full bg-crew-collectant-tint px-3 py-1 text-sm font-semibold text-crew-collectant-ink">
            {current.status}
          </span>
          <p className="max-w-[520px] text-muted-foreground">{current.text}</p>
        </div>
      </div>
    </section>
  );
}
