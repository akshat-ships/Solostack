"use client";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { AgentPanel } from "./agent-panel";
import type { Step } from "./agent-work";
import { shortDate } from "./dates";
import { blockers, firstResponses, money, type Deal } from "./model";
import { parseMinor } from "../collections/collectant-workflow";
import { TermsForm } from "./offer-form";
import { WorkIntake, type Stage } from "./work-intake";
import type { Reading } from "./read-message";
import type { DeskMode } from "./sections";

type Values = Record<string, string>;
const names = ["payer", "name", "amount", "scope", "source", "due", "blocker", "usage", "terms"];

function readForm(form: HTMLFormElement): Values {
  const data = new FormData(form);
  return Object.fromEntries(names.map((n) => [n, String(data.get(n) ?? "").trim()]));
}
function cash(raw?: string) {
  if (!raw) return undefined;
  try {
    return money(parseMinor(raw));
  } catch {
    return undefined;
  }
}

/** What the agent has so far, read from the form as it fills up. */
function progress(v: Values, unpaid: boolean, linked?: string): Step[] {
  const step = (title: string, detail?: string, optional?: string): Step =>
    detail
      ? { title, detail, state: "done" }
      : { title, detail: optional ?? "I need this from you", state: "need" };
  const reason = { ...blockers, ...firstResponses }[v.blocker as keyof typeof blockers];
  const day = /^\d{4}-\d{2}-\d{2}$/.test(v.due ?? "") ? shortDate(v.due) : undefined;
  return unpaid
    ? [
        step("Who owes you", linked ?? v.payer),
        step("How much is left", cash(v.amount)),
        step("What you delivered", v.scope),
        step("When it was due", day, "Add it later if you’re not sure"),
        step(
          "What’s holding it up",
          v.blocker && v.blocker !== "unknown" ? reason : undefined,
          "I’ll help you find out",
        ),
        step("Where they confirmed it", v.source),
      ]
    : [
        step("Who it’s from", linked ?? v.payer),
        step("What they’ll pay", cash(v.amount)),
        step("What they want", v.scope),
        step("How they can use it", v.usage, "Worth asking them"),
        step("When they’ll pay", v.terms, "Worth asking them"),
        step("Where they said it", v.source),
      ];
}

const hello = {
  collectant: "Show me what they said. The messy version is fine.",
  negotiator: "Paste their offer. I’ll pull out the numbers before you say yes.",
  reviewer: "Give me the terms. I’ll show you what’s missing or what moved.",
};

/** An agent taking on new work: it says what it found and what it still needs. */
export function AgentIntake({
  mode,
  reader,
  today,
  cases,
  open,
  ...form
}: {
  mode: DeskMode;
  reader?: boolean;
  today: string;
  cases: Deal[];
  open: (id: string) => void;
} & Omit<ComponentProps<typeof TermsForm>, "onRead" | "onTrack">) {
  const [stage, setStage] = useState<Stage>(
    mode === "collectant" && !form.payer && !form.startOffer ? "give" : "form",
  );
  const [unpaid, setUnpaid] = useState(!form.startOffer && !form.payer);
  const [values, setValues] = useState<Values>({});
  const [reading, setReading] = useState<Reading>();
  const area = useRef<HTMLDivElement>(null);
  const sync = () => {
    const element = area.current?.querySelector("form");
    if (element) setValues(readForm(element));
  };
  useEffect(sync, [unpaid, reading, stage]);
  const steps = progress(values, unpaid, form.linked?.name);
  const required = steps.filter((s) => s.state === "need" && s.detail === "I need this from you").length;
  const some = steps.some((s) => s.state === "done");
  const say =
    stage === "reading"
      ? "Give me a moment. I’m reading it all."
      : stage === "check" && !required
        ? "This is what I understood. Did I get it right?"
        : !some
          ? hello[mode]
          : !required
            ? mode === "collectant"
              ? "That’s everything I need. Save it and I’ll work out what to do next."
              : mode === "negotiator"
                ? "Got it. Save it and we’ll work out what it’s worth."
                : "Got it. Save it and I’ll check the terms."
            : reading?.hint
              ? reading.hint.line + ". Tell me the rest and I’ll know what to ask."
              : required === 1
                ? "Nearly there. I need one more thing."
                : "Good start. I still need " + required + " things.";
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <div className="lg:sticky lg:top-20">
        <AgentPanel
          short
          who={mode}
          pose={
            mode === "collectant"
              ? required && some
                ? "collectant-work"
                : "collectant-ask"
              : `${mode}-work`
          }
          say={say}
          // The card beside it already lists everything.
          steps={stage === "check" ? [] : steps}
          stepsTitle={some ? "What I have so far" : "What I’m looking for"}
        />
      </div>
      <section
        ref={area}
        onChange={sync}
        onClick={sync}
        className="min-w-0 rounded-2xl border bg-card p-4 sm:p-6"
      >
        {stage === "form" ? (
          <TermsForm {...form} fixed={mode !== "collectant"} onRead={setReading} onTrack={setUnpaid} />
        ) : (
          <WorkIntake
            stage={stage}
            setStage={setStage}
            reader={!!reader}
            linked={form.linked}
            demo={!!form.demo}
            today={today}
            cases={cases}
            open={open}
            save={form.save}
          />
        )}
      </section>
    </div>
  );
}
