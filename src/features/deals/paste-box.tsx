"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { readMessage, type Reading } from "./read-message";
import { coachReply } from "./coach";
import { CoachCard } from "./coach-card";
import { keepPaste, readPaste } from "./paste-handoff";

const examples = {
  unpaid:
    "Aster House: Yes, the ₹35,000 for two reels is with approvals. It was due by 12 December 2026. Will update you.",
  offer: "We can do ₹40,000 for 2 reels. 6 months usage, payment 45 days after posting.",
};

const labels = {
  payer: "client",
  name: "reference",
  balance: "amount",
  due: "due date",
  scope: "work",
  fee: "fee",
  usage: "usage",
  terms: "payment terms",
} satisfies Record<Reading["found"][number]["key"], string>;

/** Puts what was read into the form below, and never over something typed by hand. */
function fill(form: HTMLFormElement, reading: Reading) {
  const values = new Map<string, string>(
    reading.found.map(({ key, value }) => [key === "fee" || key === "balance" ? "amount" : key, value]),
  );
  for (const name of ["payer", "name", "amount", "scope", "due", "usage", "terms"]) {
    const field = form.elements.namedItem(name);
    if (!(field instanceof HTMLInputElement)) continue;
    const mine = field.dataset.read;
    const untouched = mine !== undefined ? field.value === mine : field.value === field.defaultValue;
    if (!untouched) continue;
    const next = values.get(name);
    if (next !== undefined) {
      field.value = next;
      field.dataset.read = field.value;
    } else if (mine !== undefined) {
      field.value = field.defaultValue;
      delete field.dataset.read;
    }
  }
  const reason = form.elements.namedItem("blocker");
  if (reason instanceof HTMLSelectElement) {
    const next = reading.hint?.value ?? "unknown";
    if (reason.value === (reason.dataset.read ?? "unknown") && reason.value !== next) {
      reason.value = next;
      reason.dataset.read = next;
      reason.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
}

/** Reads a pasted message on this device and fills in the form it sits in. */
export function PasteBox({
  unpaid,
  demo,
  label,
  onRead,
}: {
  unpaid: boolean;
  demo: boolean;
  label: string;
  onRead?: (reading: Reading) => void;
}) {
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const reading = readMessage(text, unpaid);
  const heard = unpaid ? coachReply(text) : null;
  const kind = unpaid ? "unpaid" : "offer";
  function change(next: string) {
    setText(next);
    const result = readMessage(next, unpaid);
    if (box.current?.form) fill(box.current.form, result);
    onRead?.(result);
  }
  // A visitor may arrive with the words they already typed.
  useEffect(() => {
    if (demo) return;
    const carried = readPaste(kind);
    if (!carried) return;
    keepPaste("", kind);
    change(carried);
    // Runs once for each kind of work; later edits come from typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, demo]);
  return (
    <div className="space-y-2">
      <label className="grid gap-1.5 font-semibold">
        {label}
        <textarea
          ref={box}
          rows={4}
          maxLength={4000}
          value={text}
          placeholder={"For example: " + examples[kind]}
          onChange={(e) => change(e.target.value)}
          className="block w-full rounded-lg border border-input bg-background px-4 py-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      <p className="text-sm text-muted-foreground">
        Read on this device and never saved. Only the details you check below are kept.
      </p>
      {demo && !text && (
        <Button type="button" variant="outline" onClick={() => change(examples[kind])}>
          Try an example
        </Button>
      )}
      <div role="status" className="space-y-1 text-sm">
        {reading.found.length > 0 && (
          <p className="text-info-strong">
            Filled in below: {reading.found.map((f) => labels[f.key]).join(", ")}. Check each one.
          </p>
        )}
        {text.trim() && !heard && !reading.found.length && !reading.warnings.length && (
          <p className="text-muted-foreground">
            I couldn’t pick anything out of that. Type the details below instead.
          </p>
        )}
        {reading.warnings.map((w) => (
          <p key={w} className="text-warning-strong">
            {w}
          </p>
        ))}
      </div>
      {heard && <CoachCard key={heard.id} read={heard} />}
    </div>
  );
}
