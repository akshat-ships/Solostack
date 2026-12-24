"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { longest, readAgreement, replyToAgreement } from "./clauses";
import { Reply } from "./draft-card";
import { heading, muted, panel } from "./form";

const example = `1. The Creator shall deliver two reels as per the brief, with unlimited revisions until the Client's satisfaction.
2. The fee of Rs. 35,000 shall be paid within 60 days of receipt of payment from the Brand.
3. All intellectual property in the work shall vest in the Agency upon creation, in perpetuity.
4. The Agency may terminate this agreement at any time without notice or liability.`;

/** Reads a whole agreement in the browser. The text is never saved or sent. */
export function AgreementReader() {
  const [text, setText] = useState("");
  const [skipped, setSkipped] = useState<string[]>([]);
  const findings = readAgreement(text);
  const chosen = findings.filter((f) => !skipped.includes(f.id));
  const high = findings.filter((f) => f.risk === "high").length;
  const message = replyToAgreement(chosen);
  return (
    <section className={panel}>
      <div>
        <h2 className={heading}>Got the full agreement? Read it before you sign</h2>
        <p className={muted}>
          Paste all of it. I’ll show you the clauses that cost freelancers money, and what to ask for
          instead.
        </p>
      </div>
      <label className="grid gap-1.5 font-semibold">
        The agreement
        <textarea
          rows={text ? 6 : 4}
          maxLength={longest}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setSkipped([]);
          }}
          className="block w-full rounded-lg border border-input bg-background px-4 py-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <p className={muted}>Read on this device and never saved.</p>
        {!text && (
          <Button type="button" variant="outline" onClick={() => setText(example)}>
            Try an example
          </Button>
        )}
      </div>
      {text.trim() && (
        <p role="status" className="font-display text-lg font-bold tracking-tight">
          {findings.length
            ? findings.length +
              (findings.length === 1 ? " point" : " points") +
              " to raise" +
              (high ? ", " + high + " of them serious" : "")
            : "I didn’t find the clauses I look for. Still read it yourself, because I can miss things."}
        </p>
      )}
      {findings.length > 0 && (
        <>
          <ul className="divide-y">
            {findings.map((f) => (
              <li key={f.id} className="space-y-2 py-4">
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0"
                    checked={!skipped.includes(f.id)}
                    onChange={(e) =>
                      setSkipped((old) =>
                        e.target.checked ? old.filter((id) => id !== f.id) : [...old, f.id],
                      )
                    }
                  />
                  <span className="font-semibold">{f.title}</span>
                  <span
                    className={cn(
                      "ml-auto shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold",
                      f.risk === "high"
                        ? "bg-destructive-subtle text-destructive-strong"
                        : "bg-warning-subtle text-warning-strong",
                    )}
                  >
                    {f.risk === "high" ? "Serious" : "Worth asking"}
                  </span>
                </label>
                {f.quote && (
                  <blockquote className="border-l-2 pl-3 text-muted-foreground">{f.quote}</blockquote>
                )}
                <p>{f.why}</p>
                <p className={muted}>Ask for: {f.ask}</p>
              </li>
            ))}
          </ul>
          {chosen.length > 0 && (
            <Reply key={message} label="A reply with the points you ticked" long>
              {message}
            </Reply>
          )}
        </>
      )}
      <p className={muted}>
        I look for common wording and can miss things. This isn’t legal advice. For a large or unusual
        deal, ask a lawyer.
      </p>
    </section>
  );
}
