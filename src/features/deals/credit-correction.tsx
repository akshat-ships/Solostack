"use client";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { parseMinor, remainingCash } from "../collections/collectant-workflow";
import { money, type Deal } from "./model";
import { shortDate, input, muted, heading, btn, type Submit, Field, read, Form, Text } from "./form";

export function CorrectCredit({ d, save, cancel }: { d: Deal; save: Submit; cancel: () => void }) {
  const c = d.recovery!;
  const [index, setIndex] = useState(c.receipts.length - 1);
  const receipt = c.receipts[index];
  const [value, setValue] = useState("");
  const current = remainingCash(c);
  const max = current + receipt.amountMinor;
  let corrected: number | undefined;
  try {
    corrected = /^0+(?:\.0{1,2})?$/.test(value.trim()) ? 0 : parseMinor(value);
  } catch {
    /* Show an inline hint while the amount is incomplete. */
  }
  const valid = corrected !== undefined && corrected <= max && corrected !== receipt.amountMinor;
  return (
    <>
      <h2 className={heading}>Correct a recorded credit</h2>
      <p className={muted}>This updates your records only. The original entry stays in the history.</p>
      <Form
        label="Save correction"
        submit={async (data) => {
          if (!valid || corrected === undefined) throw Error("Check the new amount before saving.");
          await save({
            type: "correct",
            target: d.creditEntries[index],
            previous: receipt.amountMinor,
            amount: corrected,
            source: read(data, "source"),
          });
        }}
      >
        <Field title="Recorded credit">
          <select
            className={input}
            value={index}
            onChange={(e) => {
              setIndex(Number(e.target.value));
              setValue("");
            }}
          >
            {c.receipts.map((r, i) => (
              <option value={i} key={d.creditEntries[i]}>
                {r.reference} · {money(r.amountMinor)} · {shortDate(r.on)}
              </option>
            ))}
          </select>
        </Field>
        <Field title="Correct amount (₹)">
          <input
            className={input + " font-semibold tabular-nums"}
            required
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-describedby="credit-instruction"
          />
        </Field>
        <p className={muted} id="credit-instruction">
          Enter the full corrected credit, up to {money(max)}. Enter 0 to remove this credit from the
          total.
        </p>
        <div aria-live="polite" className="space-y-2 rounded-lg bg-background p-4">
          <p>
            Current balance · <span className="font-semibold tabular-nums">{money(current)}</span>
          </p>
          {valid && corrected !== undefined ? (
            <>
              <p className="font-semibold">
                New balance ·{" "}
                <span className="font-semibold tabular-nums">{money(max - corrected)}</span>
              </p>
              {max > corrected && (
                <p className={muted}>Follow-ups will stay on hold until you review the balance.</p>
              )}
              {corrected === 0 && (
                <p className="text-warning-strong">
                  This releases the reference for use on another deal.
                </p>
              )}
            </>
          ) : (
            value && (
              <p className="text-warning-strong">
                {corrected === receipt.amountMinor
                  ? "This is the amount already recorded."
                  : "Enter a valid amount within the limit."}
              </p>
            )
          )}
        </div>
        <Text
          title="Reason for correction"
          name="source"
          hint="e.g. Entered the invoice total by mistake"
        />
      </Form>
      <Button className={btn} variant="outline" onClick={cancel}>
        Cancel correction
      </Button>
    </>
  );
}
