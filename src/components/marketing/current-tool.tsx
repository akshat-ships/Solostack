"use client";
import { useState } from "react";
import { pill } from "./site";

const labels = ["Keep it if", "Add Stackivo when", "Start with"];
const tools: Record<string, [string, string, string]> = {
  "A spreadsheet": [
    "You have a few clients and they pay on time.",
    "You’re writing the third follow-up this month.",
    "Collectant. Your sheet stays as it is.",
  ],
  "An invoicing app": [
    "Your invoices already go out well.",
    "Sending isn’t the problem, being paid is.",
    "Collectant. Bring the invoice you already sent.",
  ],
  "An all-in-one suite": [
    "Your whole team lives in it.",
    "You need help with one client, not another system.",
    "One agent. Nothing needs to move.",
  ],
  "Doing it by hand": [
    "You enjoy the quiet and nobody owes you.",
    "You’re not sure what to say next.",
    "Try the sample case. It takes a minute.",
  ],
};

export function CurrentTool() {
  const [current, setCurrent] = useState("An invoicing app");
  return (
    <div className="space-y-6">
      <div role="group" aria-label="What do you use now" className="flex flex-wrap gap-2">
        {Object.keys(tools).map((name) => (
          <button
            key={name}
            type="button"
            className={pill}
            aria-pressed={name === current}
            onClick={() => setCurrent(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <dl aria-live="polite" className="grid gap-4 md:grid-cols-3">
        {tools[current].map((text, i) => (
          <div key={labels[i]} className="rounded-tile border p-6">
            <dt className="text-muted-foreground">{labels[i]}</dt>
            <dd className="mt-1.5 text-xl font-semibold leading-snug">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
