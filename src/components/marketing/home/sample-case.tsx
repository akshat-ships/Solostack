"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Count } from "@/components/shared/count";
import type { CrewPose } from "@/features/crew/crew";
import { LiveCrew } from "@/features/crew/live-crew";

type Stage = "late" | "promise" | "missed" | "waiting" | "part" | "paid";
type Choice = { label: string; to: Stage; note?: string };
const again: Choice = { label: "Start again", to: "late" };
const FEE = 35000;
const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");

// A made-up case. Each choice shows what really happens to the balance.
const stages: Record<
  Stage,
  { title: string; text: string; received: number; pose: CrewPose; choices: Choice[] }
> = {
  late: {
    title: "Twelve days late",
    text: "They said “it’s with accounts”. What happens next?",
    received: 0,
    pose: "collectant-work",
    choices: [
      { label: "They promise Friday", to: "promise", note: "They promised Friday" },
      { label: "₹20,000 arrives", to: "part", note: "You confirmed ₹20,000 in your bank" },
    ],
  },
  promise: {
    title: "Friday is the promise",
    text: "A promise isn’t a payment, so nothing closes yet. Collectant waits until Friday.",
    received: 0,
    pose: "collectant-wait",
    choices: [
      { label: "Friday passes, no money", to: "missed", note: "Friday passed with no credit" },
      { label: "It all arrives", to: "paid", note: "You confirmed ₹35,000 in your bank" },
    ],
  },
  missed: {
    title: "They missed it",
    text: "Collectant drafts one short note about the missed date, and shows it to you.",
    received: 0,
    pose: "collectant-ask",
    choices: [
      { label: "Approve the note", to: "waiting", note: "You approved one follow-up and sent it" },
      again,
    ],
  },
  waiting: {
    title: "They reply: “paid half”",
    text: "Look in your bank. Only you can confirm it.",
    received: 0,
    pose: "collectant-ask",
    choices: [
      { label: "₹20,000 is there", to: "part", note: "You confirmed ₹20,000 in your bank" },
      { label: "Nothing yet", to: "promise", note: "You checked. No credit yet" },
    ],
  },
  part: {
    title: "₹15,000 left",
    text: "The part payment counts, and the rest stays open. Next, ask who approves the balance.",
    received: 20000,
    pose: "collectant-work",
    choices: [{ label: "The rest arrives", to: "paid", note: "You confirmed the last ₹15,000" }, again],
  },
  paid: {
    title: "Paid in full",
    text: "You saw the money, so the case closes. The history stays for next time.",
    received: FEE,
    pose: "collectant-paid",
    choices: [again],
  },
};
const opening = ["You pasted their last message"];

export function SampleCase() {
  const [stage, setStage] = useState<Stage>("late");
  const [log, setLog] = useState(opening);
  const now = stages[stage];
  return (
    <section aria-label="Sample case" className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="flex flex-col gap-5 rounded-band border p-5 sm:p-8">
        <div className="flex flex-wrap justify-between gap-3">
          <p>
            <strong className="text-lg font-semibold">Kite Films</strong>
            <span className="block text-muted-foreground">Launch video, agreed ₹35,000</span>
          </p>
          <p className="sm:text-right">
            <span className="text-sm text-muted-foreground">Still due</span>
            <span className="block font-display text-3xl font-extrabold tabular-nums tracking-tight">
              <Count value={FEE - now.received} format={rupees} />
            </span>
          </p>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div
            className="h-full origin-left rounded-full bg-success-strong transition-transform duration-500 ease-out motion-reduce:transition-none"
            style={{ transform: `scaleX(${now.received / FEE})` }}
          />
        </div>
        <div aria-live="polite" className="min-h-[92px]">
          <h2 className="font-sans text-xl font-semibold tracking-normal">{now.title}</h2>
          <p className="mt-1.5 text-muted-foreground">{now.text}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {now.choices.map((c) => (
            <Button
              key={c.label}
              size="lg"
              variant="outline"
              onClick={() => {
                setStage(c.to);
                setLog(c.note ? [...log, c.note] : opening);
              }}
            >
              {c.label}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-4 rounded-band bg-crew-collectant-tint/50 p-7">
        <LiveCrew pose={now.pose} className="h-[170px] w-full" />
        <h3 className="font-sans font-semibold tracking-normal">What’s on record</h3>
        <ol className="space-y-2">
          {log.map((line, i) => (
            <li key={i} className="flex gap-2.5 motion-safe:animate-page-enter">
              <Check
                className="mt-1 size-4 shrink-0 text-crew-collectant-ink"
                strokeWidth={3}
                aria-hidden
              />
              {line}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
