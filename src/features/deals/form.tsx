"use client";
import { useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseMinor } from "../collections/collectant-workflow";
import { firstResponses, blockers, type Change } from "./model";

export const shortDate = (day: string) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(day + "T00:00:00Z"));
export const input =
  "block w-full min-w-0 rounded-sm border border-input bg-card px-3 text-base font-normal text-foreground min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const muted = "text-sm text-muted-foreground";
export const heading = "text-lg font-semibold tracking-tight";
export const panel = "min-w-0 rounded-lg border bg-card p-4 sm:p-6 space-y-4";
export const btn = "min-h-11 h-auto whitespace-normal";
export type Submit = (change: Change) => Promise<void>;
export function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1 text-sm font-medium">
      {title}
      {children}
    </label>
  );
}
export function read(data: FormData, key: string) {
  return String(data.get(key) ?? "").trim();
}
export function amount(data: FormData, key: string) {
  return parseMinor(read(data, key));
}
export function Form({
  children,
  submit,
  label,
  disabled,
}: {
  disabled?: boolean;
  children: ReactNode;
  submit: (data: FormData) => Promise<void>;
  label: string;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid min-w-0 gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        try {
          await submit(new FormData(e.currentTarget));
        } catch (err) {
          setError(
            err instanceof Error && err.name !== "ZodError"
              ? err.message
              : "Check the amounts, dates and required fields.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && (
        <p role="alert" className="text-sm text-destructive-strong">
          {error}
        </p>
      )}
      <Button className={btn + " justify-self-start"} disabled={busy || disabled}>
        {busy ? "Saving…" : label}
        <ArrowRight />
      </Button>
    </form>
  );
}
export function Text({
  title,
  name,
  hint,
  value,
  optional = false,
}: {
  title: string;
  name: string;
  hint?: string;
  value?: string;
  optional?: boolean;
}) {
  return (
    <Field title={title}>
      <input
        className={input}
        name={name}
        maxLength={160}
        required={!optional}
        placeholder={hint}
        defaultValue={value}
      />
    </Field>
  );
}
export function Source({
  title = "Source or confirmation",
  hint = "e.g. Agency email, 4 Dec",
  value,
}: {
  title?: string;
  hint?: string;
  value?: string;
}) {
  return <Text name="source" title={title} hint={hint} value={value} />;
}
export function Amount({
  value,
  title = "Amount (₹)",
  name = "amount",
  hint,
}: {
  hint?: string;
  value?: number;
  title?: string;
  name?: string;
}) {
  return (
    <Field title={title}>
      <input
        className={input + " font-mono"}
        name={name}
        inputMode="decimal"
        required
        placeholder={hint ?? (name === "rate" ? "800" : "35000")}
        defaultValue={value !== undefined ? value / 100 : undefined}
      />
    </Field>
  );
}
const responseLabels = {
  claim: "Transfer reported",
  refusal: "Full payment refused",
  dispute: "Work or fee disputed",
  object: "Stop contact",
  objectClaim: "Stop contact + transfer",
} satisfies Record<keyof typeof firstResponses, string>;

export function Blocker({ value, intake = false }: { value?: string; intake?: boolean }) {
  const [selection, setSelection] = useState(value ?? "unknown");
  const response =
    intake && Object.hasOwn(firstResponses, selection)
      ? firstResponses[selection as keyof typeof firstResponses]
      : null;
  return (
    <div className="grid min-w-0 gap-1">
      <Field title="What’s holding up payment?">
        <select
          className={input}
          name="blocker"
          value={selection}
          onChange={(e) => setSelection(e.target.value)}
        >
          {Object.entries(blockers).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
          {intake && (
            <optgroup label="Payer response">
              {Object.entries(responseLabels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </Field>
      {response && (
        <p role="status" className={muted}>
          {response}.{" "}
          {selection === "object" || selection === "objectClaim"
            ? "Follow-ups will stop for this payer."
            : "Follow-ups will stay on hold for review."}
        </p>
      )}
    </div>
  );
}
export function Due() {
  return (
    <>
      <Field title="Agreed due date (optional)">
        <input type="date" name="due" className={input} />
        <span className="text-sm font-normal text-muted-foreground">
          Leave blank if unknown. You can record credits while follow-ups stay on hold.
        </span>
      </Field>
      <div className="col-span-full min-w-0">
        <Blocker intake />
      </div>
    </>
  );
}
export function opening(data: FormData) {
  const value = read(data, "blocker");
  const due = read(data, "due") || null;
  if (Object.hasOwn(firstResponses, value))
    return { due, blocker: "unknown" as const, response: value as keyof typeof firstResponses };
  return { due, blocker: value as keyof typeof blockers };
}
