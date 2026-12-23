"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { inspectIntake, titles } from "./intake";
import { keepPaste, readPaste } from "./paste-handoff";

const examples = [
  [
    "Bill to: Ambar Studio",
    "Invoice no: INV-041",
    "Amount due: ₹35,000",
    "Due date: 12 Dec 2026",
    "Deliverables: Two reels",
  ].join("\n"),
  [
    "Agency: Ambar Studio",
    "Project: Spring edit",
    "Fee: ₹35,000",
    "Deliverables: Two reels",
    "Usage: Organic only",
    "Payment terms: 30 days after publishing",
  ].join("\n"),
];

export function AssistedIntake({ unpaid, demo }: { unpaid: boolean; demo: boolean }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const { suggestions, warnings } = inspectIntake(text, unpaid);
  const panel = useRef<HTMLDetailsElement>(null);
  // A visitor may arrive with the words they already typed.
  useEffect(() => {
    if (demo) return;
    const carried = readPaste(unpaid ? "unpaid" : "offer");
    if (!carried) return;
    setText(carried);
    if (panel.current) panel.current.open = true;
  }, [unpaid, demo]);
  return (
    <div className="min-w-0">
      <details
        ref={panel}
        onToggle={(e) => {
          if (e.currentTarget.open) return;
          setText("");
          if (!demo) keepPaste("", unpaid ? "unpaid" : "offer");
        }}
        className="rounded-lg border bg-background px-4"
      >
        <summary className="cursor-pointer py-3 text-sm font-medium">
          {unpaid ? "Paste invoice or message text" : "Paste an agency brief"}
        </summary>
        <div className="space-y-3 pb-4">
          <p className="text-sm text-muted-foreground">
            Checked on this device. Remove private details first. Use one labelled field per line
            {unpaid ? " or a single message such as “We still owe you ₹5,000 for five captions.”" : "."}
          </p>
          <label className="grid gap-1 text-sm font-medium">
            {unpaid ? "Invoice or message excerpt" : "Brief excerpt"}
            <textarea
              className="min-h-36 w-full rounded-sm border border-input bg-card p-3 text-base font-normal"
              rows={5}
              placeholder={examples[unpaid ? 0 : 1]}
              value={text}
              onChange={(e) => {
                setResult("");
                setText(e.target.value);
              }}
            />
          </label>
          {demo && !text && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => {
                setResult("");
                setText(examples[unpaid ? 0 : 1]);
              }}
            >
              Try sample text
            </Button>
          )}
          {suggestions.length > 0 && (
            <dl className="divide-y text-sm">
              {suggestions.map((s) => (
                <div key={s.key} className="flex flex-wrap justify-between gap-2 py-2">
                  <dt className="text-muted-foreground">
                    {titles[s.key]} · line {s.line}
                  </dt>
                  <dd className="font-medium">{s.display}</dd>
                </div>
              ))}
            </dl>
          )}
          {warnings.map((w) => (
            <p className="text-sm text-warning-strong" key={w}>
              {w}
            </p>
          ))}
          {suggestions.length > 0 && (
            <Button
              type="button"
              className="min-h-11"
              variant="outline"
              onClick={(e) => {
                const form = e.currentTarget.form;
                if (!form) return;
                let count = 0;
                for (const { key, value } of suggestions) {
                  const field = form.elements.namedItem(
                    key === "fee" || key === "balance" ? "amount" : key,
                  );
                  if (field instanceof HTMLInputElement && !field.value.trim()) {
                    field.value = value;
                    if (field.value) count++;
                  }
                }
                setResult(
                  count
                    ? "Filled " +
                        count +
                        " empty " +
                        (count === 1 ? "field" : "fields") +
                        ". Check the details and add the source below."
                    : "Existing details kept. Review them below.",
                );
                const container = e.currentTarget.closest("details");
                if (container) {
                  container.open = false;
                  container.querySelector("summary")?.focus();
                }
                setText("");
              }}
            >
              Fill empty fields
            </Button>
          )}
        </div>
      </details>
      {result && (
        <p role="status" className="mt-2 text-sm text-info-strong">
          {result}
        </p>
      )}
    </div>
  );
}
