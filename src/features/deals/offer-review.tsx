"use client";
import { useState } from "react";
import { pricing, proposal, reviewChecks } from "./terms";

import { Button } from "@/components/ui/button";
import { parseMinor } from "../collections/collectant-workflow";
import { fields, money, compare, type Offer, type Deal } from "./model";
import {
  input,
  muted,
  heading,
  btn,
  type Submit,
  Field,
  read,
  amount,
  Form,
  Source,
  Amount,
} from "./form";
import { TermsForm } from "./offer-form";
import { Reply } from "./draft-card";

export function Negotiator({ offer, canDraft }: { offer: Offer; canDraft: boolean }) {
  const [calc, setCalc] = useState<ReturnType<typeof pricing>>();
  const [mode, setMode] = useState<"fee" | "scope">("scope");
  const [counter, setCounter] = useState("");
  let ask: number | undefined;
  if (counter.trim())
    try {
      ask = parseMinor(counter);
    } catch {
      /* Hide drafts with incomplete numbers. */
    }
  const optionalAmount = (data: FormData, key: string) => {
    const raw = read(data, key);
    return !raw || /^0+(?:\.0{1,2})?$/.test(raw) ? 0 : parseMinor(raw);
  };
  return (
    <div className="space-y-4">
      <h2 className={heading}>Does the fee cover your work?</h2>
      <p className={muted}>
        Include editing, calls and revisions. Your costs and minimum stay private and clear when you
        leave this tab.
      </p>
      <Form
        label="Check offer"
        submit={async (data) => {
          setCalc(
            pricing(
              offer,
              Number(read(data, "hours")),
              amount(data, "rate"),
              optionalAmount(data, "costs"),
              optionalAmount(data, "usage"),
              optionalAmount(data, "exclusive"),
            ),
          );
          setCounter("");
          setMode("scope");
        }}
      >
        <div className="space-y-4" onChange={() => setCalc(undefined)}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field title="Total hours">
              <input
                type="number"
                min="0.25"
                max="10000"
                step="0.25"
                required
                className={input}
                name="hours"
              />
            </Field>
            <Amount name="rate" title="Minimum ₹/hr" />
            <Amount name="costs" title="Expenses (₹)" value={0} />
          </div>
          <details className="rounded-lg border px-3">
            <summary className="cursor-pointer py-3 text-sm font-medium">Usage and exclusivity</summary>
            <p className={muted}>{offer.usage || "No usage terms entered"}</p>
            <p className={muted + " mt-2"}>
              Enter your own fee for licensing and any work you would have to turn down. Leave either at
              zero to exclude it.
            </p>
            <div className="grid gap-3 py-4 sm:grid-cols-2">
              <Amount name="usage" title="Usage fee (₹)" value={0} />
              <Amount name="exclusive" title="Exclusivity fee (₹)" value={0} />
            </div>
          </details>
        </div>
      </Form>
      {calc && (
        <div aria-live="polite" className="space-y-4">
          <div className="rounded-lg bg-background p-4 space-y-2">
            <h3 className="font-semibold">
              {calc.gap ? money(calc.gap) + " below your target" : "The offer covers your estimate"}
            </h3>
            <p className={muted}>
              Production {money(calc.production.floor)} · Rights {money(calc.extras)} · Target{" "}
              {money(calc.target)}
            </p>
            <p>{money(calc.production.hourly)}/hr after expenses, before setting aside rights fees.</p>
            {calc.gap > 0 && (
              <p className="text-sm">
                {calc.covered > 0
                  ? "At this budget, allow up to " + calc.covered + " hours after costs and rights."
                  : "After costs and rights, this budget covers less than 15 minutes of your time."}
              </p>
            )}
          </div>
          {canDraft && (
            <>
              <div className="flex flex-wrap gap-2">
                {(["scope", "fee"] as const).map((k) => (
                  <Button
                    key={k}
                    variant={mode === k ? "secondary" : "outline"}
                    className={btn}
                    aria-pressed={mode === k}
                    onClick={() => setMode(k)}
                  >
                    {k === "scope" ? "Keep the budget" : "Revise the fee"}
                  </Button>
                ))}
              </div>
              {mode === "fee" && (
                <Field title="Amount to include in the draft (₹, optional)">
                  <input
                    className={input}
                    inputMode="decimal"
                    value={counter}
                    onChange={(e) => setCounter(e.target.value)}
                    placeholder="Leave blank to discuss budget first"
                  />
                </Field>
              )}
              {mode === "fee" && counter.trim() && !ask ? (
                <p role="alert">Enter a positive amount with up to two decimal places.</p>
              ) : (
                <Reply key={mode + counter}>{proposal(offer, calc, mode, ask)}</Reply>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function Reviewer({ d, save, restricted }: { d: Deal; save: Submit; restricted: boolean }) {
  const balanceOnly = d.entries[0].change.type === "start" && d.entries[0].change.opening;
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <>
        <h2 className={heading}>Compare a new version</h2>
        <p className={muted}>
          Replace only the terms that changed. Remove any optional term missing from the new source.
        </p>
        <TermsForm base={d.draft?.offer ?? d.offer} save={save} />
        <Button variant="ghost" className={btn} onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </>
    );
  const version = d.draft?.offer ?? d.offer;
  const checks = d.recovery || (d.confirmed && !d.draft) ? [] : reviewChecks(version);
  const changed = d.draft ? compare(d.offer, d.draft.offer) : [];
  const delta = d.draft ? d.draft.offer.fee - d.offer.fee : 0;
  const effect = {
    fee: money(Math.abs(delta)) + (delta < 0 ? " less cash" : " more cash"),
    scope: "Check the extra production time before agreeing.",
    terms: "Check which event starts the clock and who controls it.",
    usage: "Confirm the channels, duration and any work you would have to turn down.",
  };
  const keys = Object.keys(fields) as (keyof Offer)[];
  const show = (o: Offer, k: keyof Offer) => (k === "fee" ? money(o.fee) : o[k] || "Unspecified");
  return (
    <>
      <h2 className={heading}>
        {d.draft
          ? changed.length === 0
            ? "No changes in these fields"
            : changed.length === 1
              ? "1 change to check"
              : changed.length + " changes to check"
          : "Check the terms"}
      </h2>
      <div className="divide-y">
        {keys.map((k) => (
          <div className="py-3" key={k}>
            <p className={muted}>{balanceOnly && k === "fee" ? "Opening balance" : fields[k]}</p>
            <span className={changed.includes(k) ? "line-through text-muted-foreground" : ""}>
              {show(d.offer, k)}
            </span>
            {d.draft && changed.includes(k) && (
              <>
                <p className="font-medium text-warning-strong">Revised · {show(d.draft.offer, k)}</p>
                <p className={muted}>{effect[k]}</p>
              </>
            )}
          </div>
        ))}
      </div>
      <p className={muted}>
        From {d.source}
        {d.draft ? " · Compared with " + d.draft.source : ""}
      </p>
      {checks.length > 0 && (
        <div className="rounded-lg bg-background p-4 space-y-3">
          <h3 className="font-semibold">Questions before agreeing</h3>
          <p className={muted}>
            Based on the {d.draft ? "revised" : "entered"} terms. Check the original message for context.
          </p>
          {checks.map((check) => (
            <div key={check.label}>
              <p className="text-sm font-medium">{check.label}</p>
              <p className="text-sm">{check.question}</p>
            </div>
          ))}
        </div>
      )}
      {!restricted &&
        !d.recovery &&
        (!d.confirmed || d.draft) &&
        (checks.length > 0 || changed.length > 0) && (
          <Reply>
            {checks.length
              ? checks
                  .slice(0, 2)
                  .map((c) => c.question)
                  .join(" ")
              : "I noticed changes to " +
                changed.map((k) => fields[k].toLowerCase()).join(", ") +
                ". Could you confirm which version we’re proceeding with before I start?"}
          </Reply>
        )}
      {!d.recovery && (
        <>
          <Button variant="outline" className={btn} onClick={() => setEditing(true)}>
            Compare another version
          </Button>
          {(!d.confirmed || d.draft) && (
            <Form
              label="Confirm agreed terms"
              submit={async (data) =>
                save({
                  type: "confirm",
                  source: read(data, "source"),
                  useDraft: read(data, "version") === "draft",
                })
              }
            >
              {d.draft && (
                <Field title="Which version did both sides agree to?">
                  <select required name="version" defaultValue="" className={input}>
                    <option value="">Choose a version</option>
                    <option value="old">Original · {d.source}</option>
                    <option value="draft">Revised · {d.draft.source}</option>
                  </select>
                </Field>
              )}
              <Source title="Where did both sides confirm these terms?" />
            </Form>
          )}
        </>
      )}
    </>
  );
}
